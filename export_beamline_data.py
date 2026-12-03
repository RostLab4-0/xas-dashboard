"""Export complete numeric columns from one raw beamline file."""

from __future__ import annotations

import argparse
import csv
from pathlib import Path

from build_beamline_preview import read_columns_and_rows
from index_beamline_tree import sniff


def write_export(path: Path, source: Path, file_format: str, columns: list[str], rows: list[list[float]], delimiter: str) -> None:
    metadata = [
        "# RostLab beamline export",
        f"# Original file: {source}",
        f"# Detected format: {file_format}",
        "# Values are complete numeric rows from the first detected data block; no smoothing or normalization was applied.",
    ]
    with path.open("w", newline="") as handle:
        for line in metadata:
            handle.write(f"{line}\n")
        if delimiter == ",":
            writer = csv.writer(handle)
            writer.writerow(columns)
            writer.writerows(rows)
        else:
            handle.write(delimiter.join(columns) + "\n")
            for row in rows:
                handle.write(delimiter.join(str(value) for value in row) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Raw beamline file")
    parser.add_argument("--x-column", required=True, help="Column for the x axis")
    parser.add_argument("--y-column", nargs="+", required=True, help="One or more columns for signals")
    parser.add_argument("--output", type=Path, required=True, help="CSV or whitespace-delimited output file")
    parser.add_argument("--format", choices=("csv", "dat"), help="Output format; inferred from the output suffix when omitted")
    args = parser.parse_args()

    file_format = sniff(args.input)["format"]
    columns, full_rows = read_columns_and_rows(args.input, file_format, max_points=None)
    requested = [args.x_column, *args.y_column]
    missing = [column for column in requested if column not in columns]
    if missing:
        raise SystemExit(f"Column(s) not found: {', '.join(missing)}\nAvailable columns: {', '.join(columns)}")
    indexes = [columns.index(column) for column in requested]
    rows = [[row[index] for index in indexes] for row in full_rows]
    output_format = args.format or ("csv" if args.output.suffix.lower() == ".csv" else "dat")
    delimiter = "," if output_format == "csv" else "    "
    args.output.parent.mkdir(parents=True, exist_ok=True)
    write_export(args.output, args.input, file_format, requested, rows, delimiter)
    print(f"Exported {len(rows)} rows and {len(requested)} columns from {args.input.name}")
