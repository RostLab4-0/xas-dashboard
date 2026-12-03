"""Build a lightweight inventory for a Source/Year/Trip beamline archive.

The inventory is deliberately separate from the raw files.  It records the
folder tree, file sizes, detected format, and column names found in headers so
the browser can offer column choices without assuming a beamline-specific
schema.  It does not copy or transform the raw archive.
"""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path


MAX_HEADER_BYTES = 262_144
NUMBER_LINE = re.compile(r"^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?(?:\s+|$)")
ELEMENT = re.compile(r"(?:^|[_\s-])([A-Z][a-z]?)(?:[_\s-]|$)")


def header_text(path: Path) -> str:
    return path.read_bytes()[:MAX_HEADER_BYTES].decode("utf-8", errors="replace")


def numeric_columns(line: str) -> list[str]:
    return [part for part in re.split(r"\s+", line.strip()) if part]


def sniff(path: Path) -> dict:
    text = header_text(path)
    lines = text.splitlines()
    nonempty = [line.strip() for line in lines if line.strip()]
    fmt = "unknown"
    columns: list[str] = []
    blocks: list[dict] = []
    metadata: dict[str, str] = {}

    spec_labels = [line[3:].strip() for line in lines if line.startswith("#L ")]
    numbered_labels = [line[3:].strip() for line in lines if line.startswith("#C ") and re.match(r"#C\s+1_", line)]
    mrcat_labels = [line.strip() for line in lines if re.match(r"^\s+energy\s+", line, re.I)]
    if any(line.startswith("#S ") for line in lines) and (spec_labels or numbered_labels):
        fmt = "spec"
        columns = (spec_labels or numbered_labels)[-1].split()
        current = None
        for line in lines:
            if line.startswith("#S "):
                current = {"scan": line[3:].strip(), "columns": []}
                blocks.append(current)
            elif line.startswith("#L ") and current is not None:
                current["columns"] = line[3:].split()
            elif line.startswith("#C ") and re.match(r"#C\s+1_", line) and current is not None:
                current["columns"] = [part.split("_", 1)[1] if "_" in part else part for part in line[3:].split()]
            elif line.startswith("#C ") and current is not None:
                if line.startswith("#C exafs_edge_energy "):
                    current["edge"] = line.split()[-1]
        for line in lines:
            if line.startswith("#F "):
                metadata["sourceFile"] = line[3:].strip()
            elif line.startswith("#D "):
                metadata["date"] = line[3:].strip()
            elif line.startswith("#C exafs_edge_energy "):
                metadata["edge"] = line.split()[-1]
    elif mrcat_labels:
        fmt = "aps-mrcat"
        columns = numeric_columns(mrcat_labels[-1])
        for line in lines:
            if line.startswith("E0="):
                metadata["E0"] = line.split("=", 1)[1].strip()
            elif line.startswith('"') and 'created at' in line:
                metadata["sourceFile"] = line.strip().strip('"')
    elif any(line.lower().startswith("# energy") for line in lines):
        fmt = "xas-column-ascii"
        columns = numeric_columns(next(line[1:] for line in lines if line.lower().startswith("# energy")))
        for line in lines:
            if line.startswith("# ") and ":" in line:
                key, value = line[2:].split(":", 1)
                if key.strip().lower() in {"facility", "beamline", "year", "cycle", "saf", "proposal", "scan id", "uid", "element", "edge", "e0", "start time"}:
                    metadata[key.strip()] = value.strip()
    elif any(line.lower() == "data:" for line in lines):
        fmt = "ssrl-microexafs"
        start = next(i for i, line in enumerate(lines) if line.strip().lower() == "data:") + 1
        for line in lines[start:]:
            value = line.strip()
            if not value or NUMBER_LINE.match(value):
                break
            columns.append(value)
        if lines and lines[0].lower().startswith("ssrl"):
            metadata["collector"] = lines[0].strip()
        if len(lines) >= 3 and "PTS:" in lines[2]:
            metadata["pointsAndColumns"] = lines[2].strip()
    elif path.suffix.lower() == ".dat":
        fmt = "column-ascii"

    sample = None
    element = metadata.get("Element") or metadata.get("element")
    match = ELEMENT.search(path.stem)
    if match:
        element = element or match.group(1)
    prefix = re.match(r"^([A-Za-z][A-Za-z0-9-]*)[_\s-]", path.stem)
    if prefix:
        sample = prefix.group(1)

    return {
        "name": path.name,
        "relativePath": path.as_posix(),
        "bytes": path.stat().st_size,
        "format": fmt,
        "sampleHint": sample,
        "elementHint": element,
        "columns": columns,
        "blocks": blocks,
        "metadata": metadata,
    }


def build(root: Path) -> dict:
    if not root.is_dir():
        raise SystemExit(f"Input directory does not exist: {root}")
    trips: dict[tuple[str, str, str], dict] = {}
    formats = Counter()
    total_bytes = 0
    total_files = 0
    for path in sorted(p for p in root.rglob("*") if p.is_file() and not p.name.startswith(".")):
        rel = path.relative_to(root)
        if len(rel.parts) < 3:
            continue
        source, year, trip = rel.parts[:3]
        key = (source, year, trip)
        entry = trips.setdefault(key, {"source": source, "year": year, "trip": trip, "files": [], "bytes": 0})
        item = sniff(path)
        item["relativePath"] = rel.as_posix()
        entry["files"].append(item)
        entry["bytes"] += item["bytes"]
        formats[item["format"]] += 1
        total_files += 1
        total_bytes += item["bytes"]

    return {
        "schemaVersion": 1,
        "root": root.name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "summary": {"sources": len({key[0] for key in trips}), "trips": len(trips), "files": total_files, "bytes": total_bytes, "formats": dict(sorted(formats.items()))},
        "trips": [trips[key] for key in sorted(trips)],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Source directory containing Source/Year/Trip")
    parser.add_argument("output", type=Path, help="JSON inventory output path")
    args = parser.parse_args()
    result = build(args.input)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(result["summary"], indent=2))
