# Tel Aviv building permits

What is being built in Tel Aviv-Yafo, where, and how long it takes.

**Interactive maps: https://themikky.github.io/TelAvivBuildingPermits/** (English and Hebrew)

In the 12 months to 20 December 2026 the city approved 8,838 new homes, more than in any calendar year since 2006. The site shows every approved building permit since 2006, 22,808 in all, in four pages:

| Page | The question it answers |
|---|---|
| Overview | How many new homes were approved, and is that a lot? |
| Where it is built | Which permits were given on my street and in my neighborhood, and is the building finished? |
| What is built | Does a neighborhood get new buildings, TAMA 38 projects or additions? |
| How long it takes | How many months pass from the request to the permit, to the start of work, and to moving in? |

Two terms that the pages use:
- **TAMA 38:** a national plan. An old building is strengthened against earthquakes and gets more floors, or a new building replaces it.
- **Form 4:** the municipality's approval that people can move in.

## Data sources

All sources are public and need no key. The municipality updates the two permit tables every night. The site uses the data to 20 December 2026.

| Data | Link |
|---|---|
| Permit requests, file | https://saopendata.blob.core.windows.net/open-data-public-site/bakasha_rishuy.csv |
| Permit requests, portal page | https://opendatasource.tel-aviv.gov.il/en/pages/item.aspx?ids=140 |
| Permit types, file | https://saopendata.blob.core.windows.net/open-data-public-site/bakasha_rishuy_mahuiot.csv |
| Permit types, portal page | https://opendatasource.tel-aviv.gov.il/en/pages/item.aspx?ids=139 |
| Neighborhoods | https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/511 |
| Building outlines of requests | https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/772 |
| Addresses | https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/527 |
| Background map | https://openfreemap.org |

The background map is © OpenMapTiles, with data © OpenStreetMap contributors, drawn with MapLibre GL JS. The raw data (about 318 MB) is not in this repository. The site in [`Figures`](Figures) holds only what it shows.

## How the numbers are made

- **Approved permit:** the municipality marks the request as "has a permit" and the permit date is filled. The year is the year of the permit.
- **One request, many rows:** the table repeats a request once for each city plan on its plot. Each request counts once here: 611,705 rows are 61,381 requests.
- **Homes:** the housing units of the permit. They are gross: a permit that demolishes 16 homes and builds 29 counts 29.
- **Kind of permit:** it comes from the permit's own labels. Permits that are labelled only "extension" or "renewal" are a separate group, because the table does not say what they build.
- **Waiting times:** medians, with the Kaplan-Meier method. A permit that still waits stays in the count, so recent years do not look faster than they are.

## Limits of the data

- A permit is not a finished building. Some permits have no recorded start of work.
- The dates of work and of Form 4 belong to the building site. A later permit on the same site carries the same dates.
- Permits of 2006 to 2008 have fewer work dates than later years, so their medians are less sure.
- A permit with few homes is often not a small building: many of them are additions, split apartments or extensions of an old decision. The video uses new buildings only where it compares sizes and move-in times.
- The table has no prices and no rents.
- The English names of the neighborhoods are transliterations, not official names.

## Run it

Python 3 with the packages in [`requirements.txt`](requirements.txt). Run the commands in `Code`:

1. `python download.py` downloads the tables and map layers into `Data/`.
2. `python main.py` builds the site into `Figures/`.
3. `python preview_image.py`, then `python main.py` again, makes the image for link previews.
4. `python check_pages.py <folder>` opens every page, saves screenshots, and fails on a script error or a blank map.
5. `python video.py` records the story video into `Video/`. It needs [ffmpeg](https://ffmpeg.org), and draws only the parts that changed since the last run.

Steps 3 to 5 need a browser: `playwright install chromium`.

Every push to `main` that changes `Figures/` publishes the site through GitHub Actions ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)).
