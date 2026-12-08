# RostLab beamline archive explorer

This repository contains the public browser interface for the RostLab beamline archive. It is intentionally small: the site is plain HTML, CSS, and JavaScript so that every part of the interface can be read and maintained directly.

## What it does

- Browses the approved `Source → Year → Trip → File` hierarchy (the full index contains 10,259 files).
- Loads full numeric data on demand for all 35 files in the July 2014 APS trip. Multi-block files offer a scan selector with row counts.
- Offers sampled previews from 16 additional trips. Each file in the index shows its current plotting coverage.
- Lets a user choose an x column and one or more y channels, including auxiliary detector channels.
- Plots selected channels with zoom, pan, and reset controls.
- Downloads selected columns for the entire active block or preview as CSV and whitespace-delimited `.dat`. Full-scan filenames identify the block and scan number. The `.dat` header also records the source path and raw file checksum.
- Links each indexed file to its corresponding path in the private lab archive for authorized users.
- Filters the file list to plottable files within a trip.

See [DEMO.md](DEMO.md) for the presentation walkthrough and current limitations.

The header photograph shows the Advanced Photon Source at Argonne, photographed by Alyssa Haroldsen in 2014 and released under CC0. The dashboard serves a resized WebP and the Geist font locally. [Original photograph](https://commons.wikimedia.org/wiki/File:APS_Synchrotron.jpg) · [Font license](assets/Geist-OFL.txt)

The site serves approved metadata, sampled previews, and derived numeric scan tables. Original files are stored in the private lab archive.

## Local preview

```sh
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>. A local HTTP server is needed because the browser fetches the JSON files from the repository root.

## Data maintenance

The full-resolution release uses the approved raw archive at commit `1098594` in `RostLab4-0/beamline-data`. To regenerate it from a local checkout of that archive, run the following in the dashboard repository.

```sh
python3 build_scan_data.py /path/to/beamline-data/Source beamline-manifest.json scan-data APS/2014/GUP38672_2014-2_12-BM
python3 -m unittest test_scan_data
```

Pass all trips intended for the release on each run. The builder currently accepts trips consisting entirely of labeled SPEC files. It checks column counts and finite numeric values and preserves scan order, repeated measurements, and empty blocks. Each file gets a separate JSON table named by its content hash. The catalog maps source paths to those tables. When preparing a different release, generate into an empty directory and review the catalog and assets together.

The JSON files at the repository root are generated from an approved archive using the indexing and preview scripts in this repository or the processing-tools repository. Do not edit the generated JSON by hand. Record the source archive version and generation date in the associated commit message.

To create one preview for each trip and detected format:

```sh
python3 build_beamline_preview.py \
  /path/to/private/Source \
  /path/to/beamline-manifest.json \
  beamline-previews.json \
  --per-trip
```

## Repository hygiene

Only project code, documentation, and approved data products belong here. Keep credentials, environment files, private keys, and original archive files outside this repository.
