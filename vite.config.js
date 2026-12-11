import { defineConfig } from "vite";
import { collections, renderProductGrid } from "./products.js";
import { guideArt } from "./guides/art.js";
import {
  renderGuideScene,
  renderGuideBadge,
  renderHomeArt,
  renderCategoryIcon
} from "./guides/art-render.js";
import { SITE } from "./site.js";
import { PLACEMENTS, renderBountyCallout } from "./bounties.js";
import { buildSitemapXml } from "./sitemap.js";

// The leading lookbehind guards against a prefixed attribute such as
// data-x-data-product-grid="k" being mistaken for the real marker.
const markerPattern = attribute =>
  new RegExp(`(<div[^>]*(?<![-\\w])${attribute}="([\\w-]+)"[^>]*>)(\\s*)(<\\/div>)`, "g");

const GRID_PATTERN = markerPattern("data-product-grid");
const SCENE_PATTERN = markerPattern("data-guide-art");
const SCENE_DECORATIVE_PATTERN = markerPattern("data-guide-scene-decorative");
const BADGE_PATTERN = markerPattern("data-guide-badge");
const HOME_PATTERN = markerPattern("data-home-art");
const ICON_PATTERN = markerPattern("data-category-icon");
const BOUNTY_PATTERN = markerPattern("data-bounty-callout");

function prerenderProducts() {
  const injected = new Map();
  const scenes = new Map();
  const badges = new Map();
  const bounties = new Map();
  let homeArtCount = 0;
  let categoryIconCount = 0;

  const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

  return {
    name: "prerender-products",
    buildStart() {
      injected.clear();
      scenes.clear();
      badges.clear();
      bounties.clear();
      homeArtCount = 0;
      categoryIconCount = 0;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        // No .test() guard: the patterns are global, so .test() would advance
        // lastIndex and desync the next page. .replace() is a no-op when
        // nothing matches, which is the same guard for free.
        return html
          .replace(GRID_PATTERN, (_m, open, key, _ws, close) => {
            bump(injected, key);
            return open + renderProductGrid(key) + close;
          })
          .replace(SCENE_PATTERN, (_m, open, key, _ws, close) => {
            bump(scenes, key);
            return open + renderGuideScene(key) + close;
          })
          .replace(SCENE_DECORATIVE_PATTERN, (_m, open, key, _ws, close) => {
            bump(scenes, key);
            return open + renderGuideScene(key, { decorative: true }) + close;
          })
          .replace(BADGE_PATTERN, (_m, open, key, _ws, close) => {
            bump(badges, key);
            return open + renderGuideBadge(key) + close;
          })
          .replace(HOME_PATTERN, (_m, open, _key, _ws, close) => {
            homeArtCount++;
            return open + renderHomeArt() + close;
          })
          .replace(ICON_PATTERN, (_m, open, key, _ws, close) => {
            categoryIconCount++;
            return open + renderCategoryIcon(key) + close;
          })
          .replace(BOUNTY_PATTERN, (_m, open, key, _ws, close) => {
            bump(bounties, key);
            return open + renderBountyCallout(key) + close;
          });
      }
    },
    closeBundle() {
      const problems = Object.keys(collections)
        .map(key => [key, injected.get(key) ?? 0])
        .filter(([, count]) => count !== 1)
        .map(([key, count]) =>
          count === 0
            ? `collection "${key}" was never injected — no page carries data-product-grid="${key}"`
            : `collection "${key}" was injected ${count} times, expected exactly 1`
        );

      // Scenes are "at least once": the home page's featured block reuses one
      // guide's scene, so a scene can legitimately appear twice. Badges are
      // "at most once" for the mirror-image reason -- the guide that carries
      // that featured scene needs no card badge, while the same guide showing
      // as two cards is still a real bug.
      //
      // Neither bound proves a guide reached the home page, because this
      // plugin only counts injections and cannot see which page each landed
      // on. That completeness check lives in verify-build.mjs, which reads the
      // built dist/index.html and asks per slug whether it is represented.
      for (const key of Object.keys(guideArt)) {
        if ((scenes.get(key) ?? 0) < 1) {
          problems.push(
            `art "${key}" has a scene that was never injected — no page carries data-guide-art="${key}" or data-guide-scene-decorative="${key}"`
          );
        }
        const badgeCount = badges.get(key) ?? 0;
        if (badgeCount > 1) {
          problems.push(
            `art "${key}" was injected as a badge ${badgeCount} times, expected at most 1`
          );
        }
      }

      // A placement with no marker earns nothing and fails silently otherwise.
      for (const key of Object.keys(PLACEMENTS)) {
        const count = bounties.get(key) ?? 0;
        if (count !== 1) {
          problems.push(
            `bounty callout for "${key}" was injected ${count} times, expected exactly 1 — check its page for data-bounty-callout="${key}"`
          );
        }
      }

      // At most once: a seasonal hero (the December holiday hero) may show the
      // featured guide's scene in place of the home art.
      if (homeArtCount > 1) {
        problems.push(
          `data-home-art was injected ${homeArtCount} times, expected at most 1`
        );
      }
      // The home page's six category cards became a row of jump chips
      // (December 2026), so category icons are optional; more than six still
      // means a duplicated marker.
      if (categoryIconCount > 6) {
        problems.push(
          `data-category-icon was injected ${categoryIconCount} times, expected at most 6`
        );
      }

      if (problems.length > 0) {
        throw new Error(`prerender-products: ${problems.join("; ")}.`);
      }
    }
  };
}

// Emits dist/sitemap.xml from the pages this build produces. See sitemap.js.
function generateSitemap() {
  let pages = [];
  return {
    name: "generate-sitemap",
    apply: "build",
    configResolved(config) {
      const input = config.build.rollupOptions.input;
      pages = typeof input === "string" ? [input] : Object.values(input ?? {});
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: buildSitemapXml(SITE.url, pages)
      });
    }
  };
}

// Cloudflare Web Analytics beacon on every built page. Pages is meant to inject
// it once Web Analytics is enabled on the project, but it did not, so the
// build adds it. Build only: local dev and preview send no pageviews.
function webAnalytics() {
  return {
    name: "web-analytics",
    apply: "build",
    transformIndexHtml: () => [{
      tag: "script",
      attrs: {
        defer: true,
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        "data-cf-beacon": JSON.stringify({ token: SITE.webAnalyticsToken })
      },
      injectTo: "body"
    }]
  };
}

export default defineConfig({
  appType: "mpa",
  plugins: [prerenderProducts(), generateSitemap(), webAnalytics()],
  build: {
    rollupOptions: {
      input: {
        home: "index.html",
        guide: "flight-attendant-travel-essentials.html",
        dogGifts: "flight-attendant-dog-gifts.html",
        classroom: "elementary-classroom-essentials.html",
        dogLovers: "dog-lover-gifts.html",
        studentPilots: "student-pilot-gifts.html",
        firstApartment: "first-apartment-tools.html",
        holiday: "holiday-gifts.html",
        retroClassroom: "retro-classroom-decor.html",
        penPal: "pen-pal-starter-kit.html",
        adventure: "adventure-travel-essentials.html",
        cozyFall: "cozy-fall-finds.html",
        whimsicalKitchen: "whimsical-kitchen-finds.html",
        hotelRoom: "flight-attendant-hotel-room-essentials.html",
        firstSolo: "first-solo-flight-gifts.html",
        checkride: "checkride-prep-gifts.html",
        newPrivatePilot: "new-private-pilot-gifts.html",
        about: "about.html",
        disclosure: "affiliate-disclosure.html",
        privacy: "privacy.html"
      }
    }
  }
});
