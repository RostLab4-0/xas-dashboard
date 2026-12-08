# Demonstration guide — December 8, 2026

## Current scope

The archive contains 10,259 files from 3 sources and 23 trips. The public
dashboard indexes all of them and plots 17 representative files from 17 trips.
The complete raw archive is in the private `beamline-data` repository. The
index and sampled preview values are public with lab approval.

## Five-minute walkthrough

1. Open <https://rostlab4-0.github.io/xas-dashboard/?v=20261208>.
2. Explain the source → year → trip → file navigation.
3. Select APS → 2014 → GUP38672_2014-2_12-BM.
4. Check **Plottable previews only**. Select `J14_Co a .1`.
5. Select `Energy` for X. Choose one Y channel, then add `i0` to demonstrate
   auxiliary channel inspection. All channels use the same Y scale.
6. Use +, the pan arrows, and Reset. Point out the changing X-axis ticks.
7. Download the preview CSV and `.dat`. The `.dat` includes source provenance
   and preserves the original column values and units.
8. Switch to SSRL → 2025 → 1-28-25_SSRL, then NSLS II → 2025 →
   6-4-2025_NSLSII. Each selection uses the columns available in that file.
9. Uncheck the preview filter to show the entire trip inventory and the link
   to the private raw source (GitHub lab access required).

## What to say

“We have moved from a dashboard tied to one experiment to an archive browser
organized by source, year, and trip. Users choose measured columns themselves.
The current public prototype plots representative sampled files, while the
complete raw collection is maintained in the private lab repository.”

## Current limits and next work

- Files without published previews are searchable but do not plot yet.
- Each preview parser currently reads the first detected data block. Multi-scan
  SPEC block selection and comparison between files are still pending.
- Preview sampling is for demonstration; it can miss narrow spectral features.
  Full-resolution loading is needed for dependable scientific inspection.
- CSV and `.dat` exports contain all loaded preview rows, regardless of zoom.
  They are not full raw-file exports or processed absorption spectra.
- Energy units and signal expressions must be verified on import into Athena
  or Larch. ASCII download functionality is implemented; end-to-end scientific
  validation in both applications is pending.
- Next implement per-file/per-trip data loading, multi-file comparison, and
  additional format support; then verify plots and exports against raw values.

## Work-log description

Improved archive navigation and preview discovery; fixed zoom/pan range
calculation; added X-axis ticks and explicit preview export labels; checked
navigation across APS, SSRL, and NSLS-II, empty search results, export button
state, and actual CSV/ASCII downloads. Record the actual time worked.
