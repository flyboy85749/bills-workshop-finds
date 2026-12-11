# Bill's Workshop Finds

A lightweight multi-page affiliate guide site intended for `finds.billsworkshopcompany.com`.

## Pages

- Home and category hub
- 15 Flight Attendant Travel Essentials guide
- 15 Flight Attendant Hotel Room Essentials guide
- 15 Gifts for Flight Attendants Who Love Dogs guide
- 15 Classroom Essentials Elementary Teachers Actually Use All Year guide
- 15 Gifts for Dog Lovers That Aren't Junk guide
- 15 Gifts for Student Pilots, Sorted by Where They Are in Training guide
- 15 Tools for a First Apartment, Sorted by What Just Went Wrong guide
- 15 Holiday Gifts, Grouped by Who You're Buying For guide
- 15 Retro Classroom Decor Finds That Warm Up a Cold Room guide
- The Ultimate Pen Pal Starter Kit: 15 Things Worth Owning guide
- 15 Adventure Travel Essentials Worth Packing guide
- 10 Cozy Amazon Fall Finds Under $40 guide
- 7 Whimsical Amazon Kitchen Finds guide
- About
- Affiliate disclosure
- Privacy policy

## Affiliate links

`SITE.amazonTag` in `site.js` is set to `billsworkshop-20`, and `finds.billsworkshopcompany.com` is registered as an approved website in Amazon Associates. Product buttons open tagged Amazon search results and carry `rel="sponsored nofollow noopener"`.

### Per-guide tracking IDs

`TRACKING_IDS` in `site.js` maps each guide to its own Amazon tracking ID, so the Associates
Earnings and Ordered Items reports can say which guide earned a sale. It is **off**
(`PER_GUIDE_TRACKING = false`) until every ID has been created in Associates Central → Account
Settings → Manage Your Tracking IDs: Amazon does not credit a tag the account does not own. IDs are
unique across all of Amazon, so change any that are taken, then flip the flag.

A new guide needs a `TRACKING_IDS` entry; `test/attribution.test.js` fails without one. The
`amzn.to` "Shop my list" links keep whatever tag they were created with.

### Click analytics

`main.js` beacons an **Amazon click** event to `/api/click` for every click or middle-click on an
Amazon link, with `guide`, `kind` (`product`, `list` or `bounty`), `item` and `position`. The
decision logic and the server-side validation are both in `clicks.js`.

`/api/click` is a Cloudflare Pages Function (`functions/api/click.js`). It writes each click to the
Workers Analytics Engine dataset bound as `CLICKS` in the Pages project (Settings → Bindings →
Analytics Engine, dataset `finds_clicks`): `blob1` guide, `blob2` kind, `blob3` item, `double1`
position (`-1` for none). Without the binding, clicks are accepted and dropped. Query them with the
Analytics Engine SQL API, for example:

```sql
SELECT blob1 AS guide, blob2 AS kind, blob3 AS item, SUM(_sample_interval) AS clicks
FROM finds_clicks
WHERE timestamp > NOW() - INTERVAL '30' DAY
GROUP BY guide, kind, item
ORDER BY clicks DESC
```

Pageviews come from Cloudflare Web Analytics, enabled on the Pages project (Metrics → Web
Analytics); Pages injects its script, so there is nothing to load in the code. The script is added
at build time, so after enabling (or re-enabling) it, push a new commit to get a fresh production build (a "Retry deployment" did
not produce one when this was set up). Don't also add the snippet by hand, or every
pageview counts twice.

### Specific products

Each product card links to an Amazon search for its `query` by default. To send a card to one
specific product instead, add its ASIN (the 10-character ID after `/dp/` in the product's URL) to
the item in `guides/<guide>.js`:

```js
  query: "dog paw print ornament kit clay",
  asin: "B0XXXXXXXX",
```

The button then reads "View on Amazon" and links to `amazon.com/dp/<ASIN>` with the guide's tag.
Keep the `query`: deleting the `asin` turns a delisted product back into a search. A malformed ASIN
fails the build. On a guide with a price claim in its title, `maxPrice` only caps the search
fallback, so check a specific product's price against the claim yourself.

Add the Pinterest account to the Amazon Associates approved social profiles before promoting there.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The production-ready static files will be in `dist/`.

## Checks

```bash
npm run verify
```

`verify` runs `html-validate` over every page, then the `node --test` unit tests in `test/`, then
the built-output checks in `scripts/verify-build.mjs`. Run `npm test` alone to check the art
registry without a build. Keep each `<title>` on one line: the `long-title` rule counts the
whitespace inside the element, so a title wrapped across lines fails the 75-character limit even
when its text is well under.

## Deployment

Hosted on Cloudflare Pages (free plan, which allows commercial use) as project
`bills-workshop-finds`, live at https://finds.billsworkshopcompany.com.

Pushing to `main` deploys to production automatically; other branches get preview URLs on
`*.pages.dev`. Build command `npm run build`, output directory `dist`; `.node-version` pins Node 24.
The free plan allows 500 builds a month, shared by every Pages project on the account.

Host config lives in two places:

- `public/_headers` (copied to `dist/_headers`): four security headers on every path, and a
  one-year immutable cache for Vite's content-hashed assets in `/assets/`. `verify-build.mjs` fails
  if it is missing from the build.
- `functions/`: the `/api/click` endpoint (see Click analytics). Pages routes only `/api/*` to
  Functions, so static pages never invoke one.

Clean URLs are built in: Pages serves `about.html` at `/about` and redirects `/about.html` there.
Because pages are served without the `.html` extension, internal links and canonical tags must use
extensionless paths.

`sitemap.xml` is generated at build time from `rollupOptions.input` in `vite.config.js` (see `sitemap.js`), so every built page is listed automatically. `verify-build.mjs` fails if the sitemap and the built pages disagree, or if any page's canonical differs from its sitemap URL. The files in `dist/` keep their `.html` names — Pages maps the clean path to them at request time.

`vercel.json` is left over from the Vercel hosting and stays until the domain has moved to
Cloudflare; then delete it.

Design and implementation notes for the deployment live in `docs/superpowers/`.

## Adding a guide

Guide content lives in `guides/<slug>.js` as an array of `{ category, name, query, reason, tip }`
objects. Register the array in `collections` in `products.js`, mark the page's container with
`data-product-grid="<slug>"`, add the page to `rollupOptions.input` in `vite.config.js`, and add
an entry to `GUIDES` in `scripts/verify-build.mjs` and to `TRACKING_IDS` in `site.js`. The build fails if a registered collection is
never injected, so a half-wired guide cannot ship. `verify-build.mjs` also fails the build if the
same product name appears in two guides, so a new guide's items need names that don't collide with
an existing guide's.

Guide art lives in `guides/art.js`, exported as `guideArt` (keyed by guide slug), plus `homeArt`
and `categoryArt` (not keyed by guide — the home-page hero and the six category icons are drawn
once and reused). Add an entry to `guideArt` with `accent` and `accentSoft` (six-digit lowercase
hex), `label` (the hero's accessible name — no quotes, angle brackets or ampersands, since it lands
in an HTML attribute), `scene` (800x500 SVG markup) and `badge` (480x320 SVG markup). Mark the
guide's hero with `data-guide-art="<slug>"`, add `<div data-guide-badge="<slug>"></div>` on the
home-page card directly above its `<a class="button">` (after the description paragraph, not as
the card's first child), and set `style="--accent: …; --accent-soft: …"` on the guide page's
`<body>`, matching the registry entry exactly. If the guide is the home page's featured guide
instead of a card, use `data-guide-scene-decorative="<slug>"` in place of `data-guide-badge`,
so the art (rendered via `renderGuideScene(slug, { decorative: true })`) isn't announced twice to
screen readers — the featured block's own heading already names the guide.

Scenes carry a brass hairline frame, since they sit alone on a guide page; badges carry no frame,
since they sit inside a `.guide-card` that already has its own border — a frame inside a frame
reads as boxy. Beyond that, motifs share one substrate — cream ground, a dashed navy route line,
flat 2px strokes, no gradients inside objects — and use `currentColor` for anything that should
pick up the accent.

Three checks make a half-arted guide's art impossible to ship. The Vite plugin's `closeBundle`
guard fails the build if a `guideArt` entry's scene is never injected (as either `data-guide-art`
or `data-guide-scene-decorative`) or if its badge is injected more than once. `verify-build.mjs`
fails if `collections`, `guideArt` and its own `GUIDES` table do not name exactly the same slugs.
`verify-build.mjs` also fails, separately, if a guide isn't represented on the built home page by
either a card badge or the featured scene. A new guide's art therefore has to be added consistently
across the registry, the build config and the home page, or the build refuses to finish.

A guide that builds and verifies is not yet reachable. Also link it in: add a card on the home
page (featured guide or guide-card grid), add its extensionless path to `public/sitemap.xml`, add it to the Pages list at the top of this
file, and
add TOC cross-links. The footer deliberately carries no per-guide links — it collapses to a single
"All guides" link so it does not grow with the guide count. Each guide's TOC aside is capped at two
cross-links plus "All guides", so adding a guide means swapping a link on the two nearest guides
rather than appending to every guide's TOC.
