# RostLab beamline archive demonstration

## Three-minute walkthrough

1. Open the [archive explorer](https://rostlab4-0.github.io/xas-dashboard/?v=20261208-scans). Choose **APS → 2014 → GUP38672_2014-2_12-BM**. All 35 files in this trip have full scan data.
2. Select **T1_Cu c .3**. The instrument recorded two scans in this file. Choose **Block 1 · #37 exafsscan**. Select **Energy** for X and **mu** for Y. Add **i0** to inspect the incident beam channel. The channels share a Y scale.
3. Zoom in, pan, then download the scan CSV or `.dat`. The export contains all 483 rows of block 1 and the columns you selected. The `.dat` header identifies the source file and scan and retains the source units.
4. Choose **Block 2 · #39 ascan**. This is a 51-row motor scan. Choose **sah** for X to see the motor-position scan. Each block keeps its own column labels.
5. Switch to **SSRL → 2025 → 1-28-25_SSRL**. Its representative file is labeled **sampled preview**. Turn on **Plottable files only** to find files with measurements. Each indexed file also links to its original in the private lab archive.

## What the lab can inspect

| Coverage | Current release |
| --- | --- |
| Archive navigation | 10,259 indexed files, 23 trips, 3 sources |
| Full-resolution plotting | One APS trip, 35 files, 37 recorded blocks, 16,264 acquisition rows |
| Sampled plotting outside the full trip | 16 representative files in 16 additional trips |
| Inventory only | Six trips currently have no public plot |

One of the 37 blocks has no recorded rows. Selecting it shows the empty state and disables downloads. The other 36 include both spectroscopy and motor scans.

For the full trip, all 894,316 numeric table values were compared with the raw SPEC files. Both browser exports for scan #37 were checked against its 483 original rows after zooming in. These checks confirm numeric fidelity. Signal choice, energy units, and reproduction of a measured curve in Athena and Larch are the next scientific checks.

## Next milestones

1. Validate the same scan independently in Athena and Larch using the original energy units and the same measured signal.
2. Expand full-resolution coverage to APS MRCAT, NSLS-II column ASCII, and SSRL MicroEXAFS, with source-to-export comparisons for each format. Review unmatched file layouts before assigning column names.
3. Let users overlay the same channel from multiple sample files in a trip. Review the comparison with William before extending it across trips.
