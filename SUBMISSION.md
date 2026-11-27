# SUBMISSION: Code for Change — HeatHaven NYC

> Status: **built and QA'd locally. NOT pushed, uploaded, or submitted.** Mohammad needs to approve first.
> Deadline: **Tue Dec 1, 2026, 8:00 PM EST** (5:00 PM PST) · https://code-for-change-global.devpost.com/

## Eligibility summary (verified Nov 27, 2026 from the official overview, rules, and schedule pages)

- **Who:** “Students only” **and** “Above the legal age of majority in their country of residence.” In New York that is **18**. This is **not** high-school-only and is **not** team-only. Companies and professional organizations are excluded. All countries except the standard Devpost exceptions, so the **United States is eligible**.
- **Mohammad:** enrolled student (confirmed), 18+ and age of majority in NY (confirmed Nov 27, 2026), lives in Elmhurst, NY, United States. **Eligible to enter solo.**
- **Fee:** $0. Online. **KYC:** none required to enter.
- **Theme:** practical technology that creates positive change in communities (education, accessibility, health, climate, community connection, or another meaningful challenge). **No tracks.**
- **Judging (overview):** Impact, Originality, Technical Execution, Presentation. **Rules page also lists usability.** Organizers’ decisions are final.
- **Required deliverables:** a complete Devpost project page (description + names of all team members), a **demo video or live demo link**, and source code or build instructions. Projects must be original work created during the hackathon period.
- **Video length:** the official rules do **not** set a maximum. Our `demo.mp4` is **1:42** (102.5 seconds), 1280×720, 30 fps, yuv420p, 48 kHz AAC.
- **Dates (official schedule page, which overrides a stale “November 21” winners line on the rules page):**
  - Submissions: Nov 4, 2026, 9:00 PM PST through **Dec 1, 2026, 5:00 PM PST (8:00 PM EST)**
  - Winners announced: **Dec 5, 2026, 6:00 AM PST**
- **Prize:** First Place **$200 cash**. Second, Third, and Honorable Mention are runner-up recognition awards (non-cash).

## Links (to fill in after approval)

- Live demo: `https://mogzz2008.github.io/heathaven-nyc/` *(after GitHub Pages deploy of the repo root)*
- Repo: `https://github.com/mogzz2008/heathaven-nyc`
- Video: YouTube link *(after Public upload of `/workspace/code-for-change-2026/demo.mp4`)*

## Exact steps to submit (after Mohammad's OK)

1. `cd /workspace/code-for-change-2026 && gh repo create mogzz2008/heathaven-nyc --public --source . --push` (or create the repo and `git push`).
2. GitHub → Settings → Pages → Deploy from branch `main`, folder `/` (root). Live URL: `https://mogzz2008.github.io/heathaven-nyc/`.
3. Upload `demo.mp4` to YouTube as **Public**. Title: “HeatHaven NYC – Code for Change 2026”.
4. On https://code-for-change-global.devpost.com/, join the hackathon if needed, **Enter a submission**, paste the fields below, and add the repo, video, live link, and screenshots from `docs/screenshots/`.
5. Submit before **Tue Dec 1, 2026, 8:00 PM EST**.

---

## Paste-ready Devpost copy

**Project name:** HeatHaven NYC

**Tagline (elevator pitch):** Official NYC heat risk, a personal safety plan, and the nearest air-conditioned place to go — plus a card so someone you trust will look in.

**Built with:** javascript, html5, css3, canvas, svg, web-audio-api, nyc-open-data, national-weather-service, node.js, puppeteer, eslint, github-pages

### Inspiration

In New York City, more people die from heat than from all other natural disasters combined. That risk is not shared equally. The city’s own Heat Vulnerability Index shows that some neighborhoods — often those with less green space, less air conditioning, and lower incomes — are far more exposed than others. I live in Elmhurst, Queens. Our official score is a medium 3 out of 5, but the next ZIP over, Corona, is a 4. Official cooling-center maps appear during emergencies. What was missing was a year-round, plan-ahead tool: your official score, a personal plan, and a real, walkable cool place, plus a way to check on a neighbor.

### What it does

- **Look up your neighborhood.** Type a ZIP code or neighborhood name (default: Elmhurst, 11373). HeatHaven shows the official Heat Vulnerability Index, from 1 (lowest risk) to 5 (highest). A 5-segment gauge springs to the score, and a citywide map colors every neighborhood by the same official index.
- **See why.** Summer surface temperature, the share of households with air conditioning, green space, and median income are compared with the median of NYC neighborhoods in the index. If a ZIP and a neighborhood disagree — Corona’s neighborhood is 3, but ZIP 11368 as a whole is 4 — both official numbers are shown. The boundaries are different, and we do not hide that.
- **Go somewhere cool.** Libraries, Parks recreation centers, and official city pools are ranked by walking distance. Elmhurst Library is a 2-minute walk from the center of ZIP 11373. Hours are parsed from official listings so you can see “open now” or “closed now,” plus accessibility and a map link. Official cooling centers are activated during a heat emergency — the app tells you to call 311.
- **Make a personal plan.** The official index is never changed. Checkboxes drawn from CDC and city heat guidance (age 65+, young children, pregnancy, chronic illness, no working AC, outdoor work, living alone, top floor, prior heat illness) add planning points and a care tier: Stay aware, Make a plan, High care, or Highest care.
- **Hand someone a buddy card.** Type a name, print a card with the nearest cool place and the signs of heat exhaustion versus heat stroke (call 911).
- **Live weather, honestly.** The National Weather Service forecast and heat alerts load when they can. If they cannot, the app says so. A mute toggle (M) silences the sound cues.

### How we built it

A zero-backend static site in vanilla HTML, CSS, and ES modules. No framework, no runtime dependencies, ready for GitHub Pages.

- Official extracts in `data-raw/` are compiled by `npm run data` into one compact dataset: 184 ZCTAs, 197 scored neighborhoods, 218 libraries, 20 recreation centers, and 91 pools, with simplified 2020 NTA map polygons.
- Walking time uses a haversine distance and a 3 mph walking speed. Library hours are parsed from the published text and evaluated in America/New_York.
- The personal plan is a transparent, documented point model. It is a planning tool, not a medical diagnosis, and the official HVI is displayed separately.
- The interface is built to feel alive: a 60 fps heat-atmosphere canvas, a springing HVI gauge, number count-ups, a glowing choropleth, hover micro-interactions, and subtle Web Audio cues with a mute toggle. Interactive gauges and cards use `user-select: none` so a demo recording never picks up stray text selection.
- Quality:
  - 21 unit and data tests (`node --test`), including a rebuild-from-raw identity test, plus ESLint with 0 warnings.
  - 23 headless-Chrome end-to-end checks covering search typo tolerance, Corona’s ZIP-versus-neighborhood note, filters, the highest-care plan, HTML-escaping on the buddy card, keyboard access, mobile and tablet layout, and zero application console errors.

### Challenges we ran into

- Heat risk is published at more than one geography. The Open Data file is official HVI by ZIP; the Health Department’s interactive index is official HVI by 2020 neighborhood, with the component factors. We kept both, and we surface it when they differ.
- “Cooling centers” only exist when the city activates them. Shipping a stale 2020 emergency-site list would have been misleading, so we plan ahead with year-round air-conditioned public places and send people to 311 for official centers during a heat emergency.
- Library hours arrive as free text in several formats. We wrote a parser and test it against Elmhurst Library’s official listing, including “open now” in New York time.

### Accomplishments that we're proud of

- Every score on the screen is a real official number, not a stub.
- The first three seconds show a living map of heat inequity across the city, with Elmhurst’s official 3 already on the gauge.
- A highest-care plan for an older neighbor without air conditioning names the actual nearest library and can be printed as a buddy card the same afternoon.

### What we learned

Social-good tools earn trust by being precise about sources and humble about what they are not. HeatHaven will not diagnose you, and it will not pretend a ZIP score and a neighborhood score are the same thing.

### What's next for HeatHaven

- Spanish, Bengali, and Chinese, reviewed by native speakers — Elmhurst is one of the most linguistically diverse places in the country.
- A small building-level pilot: buddy cards and library-hour flyers in a few Elmhurst walk-ups, measured by how many neighbors named a cool place they would actually go.
- Optional, privacy-respecting SMS reminders when a heat advisory is issued.

### Limitations

English-only today. Library “open now” depends on published hours and can miss holiday closures. Recreation-center and pool hours should be confirmed with NYC Parks. Live weather needs a network connection; the rest of the app works offline from the bundled official data. HeatHaven is a planning tool, not a medical diagnosis, and not a substitute for 911.

---

## Video

- File: `/workspace/code-for-change-2026/demo.mp4`
- Length: **1:42** (102.5 s)
- Format: 1280×720, 30 fps, yuv420p, AAC 48 kHz stereo
- Narration: `edge-tts` voice `en-US-AndrewNeural` at +8% rate, recorded against the live app, with a title card and a still end card held through the final frame (no black screen)
- Script: `video/narration.json`

## Screenshots (`docs/screenshots/`)

01-hero-elmhurst · 02-corona · 03-places-elmhurst · 04-plan-highest · 05-buddy-card · 06-desktop-full · 07-tablet · 08-mobile-hero · 09-mobile-places · 10-mobile-plan

## QA counts (this build)

- Unit/data tests: **21/21**
- ESLint: **0 errors, 0 warnings**
- Headless-Chrome E2E: **23/23**, including desktop, tablet, and mobile, and zero application console or page errors
