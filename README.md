# Data projects showcase

Interactive case studies for three public-data projects, built as a static site (plain HTML, CSS, JavaScript and SVG, no build step, no external libraries).

- `/` overview and how the projects were built
- `/nhs` NHS waiting times, Sherwood Forest Hospitals compared with England
- `/heating` home heating across the NG postcodes
- `/freight` HGV delay on the M1 between J24 and J30

The charts use aggregated figures only, generated from the three projects' clean tables (the script only reads the sibling repos):

    python3 tools/build_data.py   # writes site/data.js

The site is the `site/` folder. No addresses, postcodes of individual homes or certificate numbers are included.

Source projects (sibling folders, private repositories for now): `nhs-rtt`, `home-heating-epc` and `m1-freight-webtris`.
