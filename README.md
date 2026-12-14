# Data projects showcase

Interactive case studies for two public-data projects, built as a static site (plain HTML, CSS, JavaScript and SVG, no build step, no external libraries).

- `/` overview and how the projects were built
- `/nhs` NHS waiting times, Sherwood Forest Hospitals compared with England
- `/heating` home heating across the NG postcodes

The charts use aggregated figures only, generated from the two projects' clean tables:

    python3 tools/build_data.py   # writes site/data.js

The site is the `site/` folder. No addresses, postcodes of individual homes or certificate numbers are included.

Source projects: [nhs-rtt](https://github.com/ravindrareddy-mallireddy/nhs-rtt) and [home-heating-epc](https://github.com/ravindrareddy-mallireddy/home-heating-epc) (both private for now).
