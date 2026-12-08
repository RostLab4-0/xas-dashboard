# RostLab beamline archive explorer

This repository contains the public browser interface for the RostLab beamline archive. It is intentionally small: the site is plain HTML, CSS, and JavaScript so that every part of the interface can be read and maintained directly.

## What it does

- Browses the approved `Source → Year → Trip → File` hierarchy (the full index contains 10,259 files).
- Reads available columns from 17 representative previews covering the trips and supported formats that can be parsed locally.
- Lets a user choose an x column and one or more y channels, including auxiliary detector channels.
- Plots selected channels with zoom, pan, and reset controls.
- Downloads the displayed preview rows as CSV or whitespace-delimited `.dat` text with provenance comments.
- Links each indexed file to its corresponding path in the private lab archive for authorized users.
- Marks preview availability and can filter the file list to plottable previews.

See [DEMO.md](DEMO.md) for the presentation walkthrough and current limitations.

The public site contains the approved metadata index and representative sampled rows. It does not publish the complete raw archive. Full raw files and the reproducible indexing/export tools belong in the restricted lab repositories.

## Local preview

```sh
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>. A local HTTP server is needed because the browser fetches the JSON files from the repository root.

## Data maintenance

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

Only project code, documentation, and approved sample metadata belong here. Do not commit credentials, environment files, private keys, complete raw archives, or packaged source bundles.
