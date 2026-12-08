"""Publish the numeric scan blocks from selected SPEC trips for on-demand plotting."""

import argparse
import hashlib
import json
import math
import re
from pathlib import Path


def spec_blocks(text):
    blocks = []
    block = None
    width = None
    for number, raw_line in enumerate(text.splitlines(), 1):
        line = raw_line.strip()
        if line.startswith("#S "):
            parts = line[3:].split()
            if not parts or not parts[0].isdigit():
                raise ValueError(f"line {number}: missing scan number")
            block = {"scan": parts[0], "type": parts[1] if len(parts) > 1 else "",
                     "columns": [], "rows": []}
            blocks.append(block)
            width = None
        elif block is None or not line:
            continue
        elif line.startswith("#N "):
            width = int(line[3:].strip())
        elif line.startswith("#L "):
            if block["columns"]:
                raise ValueError(f"line {number}: repeated labels within a scan")
            labels = re.split(r"\t+|\s{2,}", line[3:].strip())
            if width and len(labels) != width:
                labels = line[3:].split()
            if (width and len(labels) != width) or len(set(labels)) != len(labels):
                raise ValueError(f"line {number}: ambiguous column labels")
            block["columns"] = labels
        elif not line.startswith("#"):
            try:
                row = [float(token) for token in line.split()]
            except ValueError as exc:
                raise ValueError(f"line {number}: non-numeric scan row") from exc
            if len(row) != len(block["columns"]) or not all(map(math.isfinite, row)):
                raise ValueError(f"line {number}: invalid row width or non-finite value")
            block["rows"].append(row)
    if not blocks:
        raise ValueError("no SPEC scan blocks")
    return blocks


def build(source, manifest, output, trip_paths):
    trips = {"/".join([t["source"], t["year"], t["trip"]]): t for t in manifest["trips"]}
    catalog = {}
    output.mkdir(parents=True, exist_ok=True)
    for trip_path in trip_paths:
        if trip_path not in trips:
            raise ValueError(f"Trip missing from manifest: {trip_path}")
        for file in trips[trip_path]["files"]:
            path = file["relativePath"]
            if file["format"] != "spec":
                raise ValueError(f"{path}: only SPEC trips are supported by this release builder")
            raw = (source / path).read_bytes()
            if len(raw) != file["bytes"]:
                raise ValueError(f"{path}: size differs from manifest")
            try:
                blocks = spec_blocks(raw.decode("utf-8"))
            except ValueError as exc:
                raise ValueError(f"{path}: {exc}") from exc
            data = {"sourceSha256": hashlib.sha256(raw).hexdigest(), "blocks": blocks}
            payload = json.dumps(data, separators=(",", ":"), allow_nan=False).encode()
            asset = hashlib.sha256(payload).hexdigest() + ".json"
            (output / asset).write_bytes(payload)
            catalog[path] = asset
    (output / "index.json").write_text(json.dumps(catalog, sort_keys=True, indent=2) + "\n")
    return catalog


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Private archive's Source directory")
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path, help="Directory for derived numeric data")
    parser.add_argument("trips", nargs="+", help="All approved SPEC trips to include as source/year/trip")
    args = parser.parse_args()
    catalog = build(args.source, json.loads(args.manifest.read_text()), args.output, args.trips)
    print(f"Published numeric tables for {len(catalog)} files.")
