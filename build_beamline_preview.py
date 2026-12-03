"""Create small, reviewable numeric previews from representative beamline files.

The default selects one file for each detected format. ``--per-trip`` selects
one file for each trip and detected format so the browser can cover the archive
without publishing the complete raw files.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path


MAX_POINTS = 400
PREVIEW_FORMATS = {"spec", "aps-mrcat", "ssrl-microexafs", "xas-column-ascii"}


def numbers(line: str) -> list[float] | None:
    try:
        values = [float(value) for value in line.split()]
    except ValueError:
        return None
    return values or None


def read_columns_and_rows(path: Path, file_format: str, max_points: int | None = MAX_POINTS) -> tuple[list[str], list[list[float]]]:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    columns: list[str] = []
    rows: list[list[float]] = []

    if file_format == "spec":
        for index, line in enumerate(lines):
            if line.startswith("#L "):
                columns = line[3:].split()
                for data_line in lines[index + 1:]:
                    if data_line.startswith("#"):
                        break
                    values = numbers(data_line)
                    if values and len(values) >= len(columns):
                        rows.append(values[:len(columns)])
                break
    elif file_format == "aps-mrcat":
        for index, line in enumerate(lines):
            if line.strip().lower().startswith("energy "):
                columns = line.split()
                for data_line in lines[index + 1:]:
                    values = numbers(data_line)
                    if values and len(values) >= len(columns):
                        rows.append(values[:len(columns)])
                break
    elif file_format == "xas-column-ascii":
        for index, line in enumerate(lines):
            if line.lower().startswith("# energy"):
                columns = line[1:].split()
                for data_line in lines[index + 1:]:
                    values = numbers(data_line)
                    if values and len(values) >= len(columns):
                        rows.append(values[:len(columns)])
                break
    elif file_format == "ssrl-microexafs":
        try:
            start = next(index for index, line in enumerate(lines) if line.strip().lower() == "data:") + 1
        except StopIteration:
            start = len(lines)
        first_data = next((index for index in range(start, len(lines)) if numbers(lines[index])), len(lines))
        columns = [line.strip() for line in lines[start:first_data] if line.strip()]
        for data_line in lines[first_data:]:
            values = numbers(data_line)
            if values and len(values) >= len(columns):
                rows.append(values[:len(columns)])

    if not columns or not rows:
        return [], []
    if not max_points or len(rows) <= max_points:
        return columns, rows
    step = max(1, math.ceil(len(rows) / max_points))
    sampled = rows[::step]
    if sampled[-1] != rows[-1]:
        sampled.append(rows[-1])
    return columns, sampled


def build(source_root: Path, manifest_path: Path, per_trip: bool = False) -> dict:
    manifest = json.loads(manifest_path.read_text())
    previews: dict[str, dict] = {}
    selected: set[tuple[str, ...]] = set()
    for trip in manifest["trips"]:
        for file in trip["files"]:
            if file["format"] not in PREVIEW_FORMATS:
                continue
            selection_key = (trip["source"], trip["year"], trip["trip"], file["format"]) if per_trip else (file["format"],)
            if selection_key in selected:
                continue
            path = source_root / file["relativePath"]
            columns, rows = read_columns_and_rows(path, file["format"])
            if not columns or not rows:
                continue
            selected.add(selection_key)
            previews[file["relativePath"]] = {
                "source": trip["source"],
                "year": trip["year"],
                "trip": trip["trip"],
                "format": file["format"],
                "columns": columns,
                "rows": rows,
            }
    return {"schemaVersion": 1, "maxPoints": MAX_POINTS, "previews": previews}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Source directory containing Source/Year/Trip")
    parser.add_argument("manifest", type=Path, help="Archive manifest JSON")
    parser.add_argument("output", type=Path, help="Preview JSON output")
    parser.add_argument("--per-trip", action="store_true", help="Include one representative preview per trip and detected format")
    args = parser.parse_args()
    result = build(args.source, args.manifest, args.per_trip)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"previews": len(result["previews"]), "formats": sorted({item["format"] for item in result["previews"].values()})}, indent=2))
