# HeatHaven NYC

Official neighborhood heat risk, a personal safety plan, and the nearest places to cool down.

A zero-backend static web app for [Code for Change 2026](https://code-for-change-global.devpost.com/). It uses the NYC Department of Health Heat Vulnerability Index and official city facility data so a New Yorker — starting in Elmhurst, Queens — can see their real risk and leave with a plan.

**Live demo (after GitHub Pages):** `https://mogzz2008.github.io/heathaven-nyc/`

## What it does

- Look up a ZIP code or neighborhood and see the official **Heat Vulnerability Index** (1 = lowest risk, 5 = highest).
- Compare summer surface temperature, household air-conditioning access, green space, and median income with the citywide neighborhood median.
- Find the nearest year-round cool indoor places: public libraries (with real hours, accessibility, and “open now”), Parks recreation centers, and official city pools.
- Build a **personal heat-care plan**. The official index is never altered; CDC and city guidance add planning points for age, health, no air conditioning, outdoor work, living alone, and more.
- Print a **buddy card** so someone you trust will look in on a hot day.

## Data (all public, bundled for offline use)

| Source | What we use |
|---|---|
| [Heat Vulnerability Index Rankings](https://data.cityofnewyork.us/Health/Heat-Vulnerability-Index-Rankings/4mhf-duep) (DOHMH) | Official HVI 1–5 by 2020 ZCTA |
| [Interactive Heat Vulnerability Index](https://a816-dohbesp.nyc.gov/IndicatorPublic/data-features/hvi/) (DOHMH EHDP data) | 2020 neighborhood scores plus surface temperature, AC, green space, income |
| NYC Open Data `i7jb-7jku`, Facilities DB `ji82-xba5`, Queens Library Branches `kh3d-xhq7` | Library locations, hours, accessibility, addresses |
| NYC Facilities Database + [NYC Parks Pools](https://data.cityofnewyork.us/d/y5rm-wagw) | Recreation centers and pools |
| NYC Health MODZCTA names; Census 2020 Gazetteer | Neighborhood names and centroids |
| [api.weather.gov](https://www.weather.gov) | Live forecast and heat alerts (with an honest fallback) |

Retrieved November 27, 2026. Run `npm run data` to rebuild `data/app-data.json` from `data-raw/`.

## Run it locally

```bash
npm install
npm run data    # rebuild from official extracts
npm test        # unit + data tests
npm run lint    # ESLint, zero warnings
npm run serve   # http://127.0.0.1:8095
npm run qa:browser
```

No build step and no runtime dependencies. The site is plain HTML, CSS, and ES modules, ready for GitHub Pages from the repository root.

## Quality

- 21 unit and data tests (`node --test`), including a test that rebuilds the dataset from the raw public extracts
- ESLint with 0 warnings
- 23 headless-Chrome end-to-end checks (desktop, tablet, and mobile; zero application console errors)

## License

MIT. Official data remains the work of the New York City agencies that published it.
