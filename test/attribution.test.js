import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE, TRACKING_IDS, PER_GUIDE_TRACKING, amazonTagFor } from "../site.js";
import { collections, amazonUrl, amazonProductUrl, productUrl, renderProductGrid, GROUPED_GUIDES, groupId, splitLead } from "../products.js";
import { clickProperties, guideFromPath, trackAmazonClicks, CLICK_EVENT } from "../clicks.js";
import { buildSitemapXml, pagePath, pageUrl } from "../sitemap.js";

// --- tracking IDs -----------------------------------------------------------

test("every guide has a proposed tracking ID, and no ID names a missing guide", () => {
  assert.deepEqual(Object.keys(TRACKING_IDS).sort(), Object.keys(collections).sort());
});

test("tracking IDs are well-formed and unique", () => {
  const ids = Object.values(TRACKING_IDS);
  for (const id of ids) assert.match(id, /^[a-z0-9]+-20$/, id);
  assert.equal(new Set(ids).size, ids.length, "two guides share a tracking ID");
  assert.ok(!ids.includes(SITE.amazonTag), "a guide reuses the site-wide tag");
});

test("with per-guide tracking off, every guide uses the site-wide tag", () => {
  for (const key of Object.keys(collections)) {
    assert.equal(amazonTagFor(key, { perGuide: false }), SITE.amazonTag);
  }
});

test("with per-guide tracking on, each guide uses its own ID", () => {
  for (const [key, id] of Object.entries(TRACKING_IDS)) {
    assert.equal(amazonTagFor(key, { perGuide: true }), id);
  }
});

test("an unknown guide falls back to the site-wide tag rather than an empty one", () => {
  assert.equal(amazonTagFor("not-a-guide", { perGuide: true }), SITE.amazonTag);
});

test("rendered product links carry the live tag and click attributes", () => {
  const html = renderProductGrid("student-pilot-gifts");
  const tag = amazonTagFor("student-pilot-gifts");
  const cards = collections["student-pilot-gifts"].length;
  assert.equal(html.split(`tag=${tag}"`).length - 1, cards);
  assert.equal(html.split("data-amazon-item=").length - 1, cards);
  assert.match(html, /data-amazon-position="1"/);
  assert.match(html, new RegExp(`data-amazon-position="${cards}"`));
  // The flag is part of the contract this test documents.
  assert.equal(typeof PER_GUIDE_TRACKING, "boolean");
});

test("amazonUrl leaves the tag off entirely when given none", () => {
  assert.ok(!amazonUrl("pilot logbook").includes("tag="));
  assert.ok(amazonUrl("pilot logbook", undefined, "x-20").endsWith("tag=x-20"));
});

// --- specific products ---------------------------------------------------------

test("an item with an asin links to that product, tagged", () => {
  const item = { query: "pilot logbook", asin: "B0ABC12345" };
  assert.equal(productUrl(item, "x-20"), "https://www.amazon.com/dp/B0ABC12345?tag=x-20");
  assert.equal(amazonProductUrl("B0ABC12345"), "https://www.amazon.com/dp/B0ABC12345");
});

test("an item without an asin still links to a search, price cap included", () => {
  const item = { query: "pilot logbook", maxPrice: 40 };
  assert.equal(productUrl(item, "x-20"), amazonUrl("pilot logbook", 40, "x-20"));
});

test("a malformed asin fails loudly instead of shipping a dead link", () => {
  for (const bad of ["b0abc12345", "B0ABC1234", "B0ABC123456", "https://amzn.to/x"]) {
    assert.throws(() => amazonProductUrl(bad), /not a valid ASIN/, bad);
  }
});

test("every asin in the guides is well-formed, and every item keeps a fallback query", () => {
  for (const [key, items] of Object.entries(collections)) {
    for (const item of items) {
      assert.ok(item.query, `${key}: "${item.name}" has no query to fall back on`);
      if ("asin" in item) assert.match(item.asin, /^[A-Z0-9]{10}$/, `${key}: "${item.name}"`);
    }
  }
});

test("a card with an asin says View on Amazon; a search card says See options", () => {
  const items = collections["student-pilot-gifts"];
  const original = items[0];
  items[0] = { ...original, asin: "B0ABC12345" };
  try {
    const html = renderProductGrid("student-pilot-gifts");
    const tag = amazonTagFor("student-pilot-gifts");
    assert.ok(html.includes(`href="https://www.amazon.com/dp/B0ABC12345?tag=${tag}"`));
    // Count from the data, so the test holds as real ASINs are added to the guide.
    const direct = items.filter(item => item.asin).length;
    assert.equal(html.split(">View on Amazon <").length - 1, direct);
    assert.equal(html.split(">See options on Amazon <").length - 1, items.length - direct);
    assert.match(html, /aria-label="View on Amazon: [^"]+"/);
  } finally {
    items[0] = original;
  }
});

// --- click events -------------------------------------------------------------

test("guideFromPath reads clean and .html paths", () => {
  assert.equal(guideFromPath("/student-pilot-gifts"), "student-pilot-gifts");
  assert.equal(guideFromPath("/student-pilot-gifts.html"), "student-pilot-gifts");
  assert.equal(guideFromPath("/student-pilot-gifts/"), "student-pilot-gifts");
  assert.equal(guideFromPath("/"), "home");
});

test("a product button reports its item and position", () => {
  const props = clickProperties(
    "https://www.amazon.com/s?k=pilot+logbook&tag=billsworkshop-20",
    "/student-pilot-gifts",
    { amazonItem: "Paper pilot logbook", amazonPosition: "2" }
  );
  assert.deepEqual(props, {
    guide: "student-pilot-gifts",
    kind: "product",
    item: "Paper pilot logbook",
    position: 2
  });
});

test("a Shop-my-list shortlink reports as a list click named by its code", () => {
  assert.deepEqual(clickProperties("https://amzn.to/4iUUMF1", "/flight-attendant-travel-essentials"), {
    guide: "flight-attendant-travel-essentials",
    kind: "list",
    item: "4iUUMF1",
    position: null
  });
});

test("a link.amazon shortlink reports as a list click named by its code", () => {
  assert.deepEqual(clickProperties("https://link.amazon/B0dgkUkdM", "/flight-attendant-travel-essentials"), {
    guide: "flight-attendant-travel-essentials",
    kind: "list",
    item: "B0dgkUkdM",
    position: null
  });
});

test("non-Amazon links and junk hrefs send nothing", () => {
  assert.equal(clickProperties("https://www.etsy.com/shop/BillsWorkshopCompany", "/"), null);
  assert.equal(clickProperties("https://billsworkshopcompany.com", "/"), null);
  assert.equal(clickProperties("https://amazon.com.evil.example/", "/"), null);
  assert.equal(clickProperties("not a url", "/"), null);
});

/** Just enough of the DOM for the delegated listener. */
function fakeDocument(pathname) {
  globalThis.Element ??= class Element {};
  const listeners = {};
  return {
    location: { pathname },
    addEventListener: (type, fn) => (listeners[type] = fn),
    fire(type, link, extra = {}) {
      const target = Object.assign(new globalThis.Element(), { closest: () => link });
      listeners[type]({ type, target, button: 0, ...extra });
    }
  };
}

test("trackAmazonClicks sends one event per Amazon click, including middle-clicks", () => {
  const sent = [];
  const doc = fakeDocument("/holiday-gifts");
  trackAmazonClicks(doc, (name, props) => sent.push([name, props]));

  const product = { href: "https://www.amazon.com/s?k=x", dataset: { amazonItem: "X", amazonPosition: "3" } };
  doc.fire("click", product);
  doc.fire("auxclick", product, { button: 1 });
  doc.fire("auxclick", product, { button: 2 }); // right-click: context menu, not a visit
  doc.fire("click", { href: "https://www.etsy.com/", dataset: {} });
  doc.fire("click", null); // clicked something that is not inside a link

  assert.equal(sent.length, 2);
  for (const [name, props] of sent) {
    assert.equal(name, CLICK_EVENT);
    assert.deepEqual(props, { guide: "holiday-gifts", kind: "product", item: "X", position: 3 });
  }
});

// --- sitemap ------------------------------------------------------------------

test("pagePath maps built files to clean URLs", () => {
  assert.equal(pagePath("index.html"), "/");
  assert.equal(pagePath("about.html"), "/about");
  assert.equal(pagePath("./checkride-prep-gifts.html"), "/checkride-prep-gifts");
  assert.throws(() => pagePath("guides/x.html"), /subdirectory/);
});

test("pageUrl tolerates a trailing slash on the base", () => {
  assert.equal(pageUrl("https://e.com/", "about.html"), "https://e.com/about");
  assert.equal(pageUrl("https://e.com", "index.html"), "https://e.com/");
});

test("buildSitemapXml lists each page once, in order, with no lastmod", () => {
  const xml = buildSitemapXml("https://e.com", ["index.html", "a.html", "b.html", "a.html"]);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(locs, ["https://e.com/", "https://e.com/a", "https://e.com/b"]);
  assert.ok(!xml.includes("<lastmod>"));
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
});

test("buildSitemapXml escapes XML special characters", () => {
  assert.match(buildSitemapXml("https://e.com", ["a&b.html"]), /<loc>https:\/\/e.com\/a&amp;b<\/loc>/);
});

// --- grouped guides ------------------------------------------------------------

test("a grouped guide renders one headed section per person, keeping card ids and positions", () => {
  const items = collections["holiday-gifts"];
  const html = renderProductGrid("holiday-gifts");
  const categories = [...new Set(items.map(item => item.category))];
  assert.equal(html.split('class="product-group"').length - 1, categories.length);
  for (const category of categories) {
    assert.match(html, new RegExp(`<h2 id="${groupId(category)}">`));
  }
  assert.equal(html.split('class="product-card"').length - 1, items.length);
  assert.match(html, /id="item-1"/);
  assert.match(html, new RegExp(`data-amazon-position="${items.length}"`));
});

test("guides that are not grouped still render a flat grid", () => {
  for (const key of Object.keys(collections)) {
    if (GROUPED_GUIDES.has(key)) continue;
    assert.ok(!renderProductGrid(key).includes("product-group"), key);
  }
});

test("groupId turns a category into a stable heading id", () => {
  assert.equal(groupId("for the dog lover"), "for-the-dog-lover");
  assert.equal(groupId("For the first place!"), "for-the-first-place");
});

// --- card density -----------------------------------------------------------

test("splitLead keeps the first sentence visible and folds the rest", () => {
  assert.deepEqual(splitLead("One sentence only."), ["One sentence only.", ""]);
  assert.deepEqual(splitLead("First one. Second one. Third."), ["First one.", "Second one. Third."]);
});

test("every card folds its tip behind a Buying tips summary", () => {
  for (const [key, items] of Object.entries(collections)) {
    const html = renderProductGrid(key);
    assert.equal(html.split('<details class="product-more">').length - 1, items.length, key);
    assert.equal(html.split("What to look for:").length - 1, items.length, key);
  }
});

test("a search card with checkFor shows it above the button; a direct card never does", () => {
  const html = renderProductGrid("holiday-gifts");
  const searchCards = collections["holiday-gifts"].filter(i => !i.asin);
  assert.ok(searchCards.length > 0 && searchCards.every(i => i.checkFor), "every holiday search card needs checkFor");
  assert.equal(html.split('class="product-check"').length - 1, searchCards.length);
  assert.match(html, /<\/details>\s*<p class="product-check">[^]*?<\/p>\s*<a class="button/);
});

test("holiday gifts: Prime follows the first trio and the Audible gift the third", () => {
  const html = renderProductGrid("holiday-gifts");
  const prime = html.indexOf('data-bounty-callout="holiday-gifts"');
  const audible = html.indexOf('data-bounty-callout="holiday-gifts-audible-gift"');
  assert.ok(prime > html.indexOf('id="for-the-dog-lover"') && prime < html.indexOf('id="for-the-flight-attendant"'));
  assert.ok(audible > html.indexOf('id="for-the-student-pilot"') && audible < html.indexOf('id="for-the-teacher"'));
});

test("holiday gifts: an Etsy line closes the four groups the shop designs for, and no other", () => {
  const html = renderProductGrid("holiday-gifts");
  const groups = html.split('<section class="product-group"').slice(1);
  const withEtsy = groups.filter(group => group.includes('class="group-etsy"'));
  assert.equal(withEtsy.length, 4);
  assert.ok(!groups.find(group => group.includes('id="for-the-first-apartment"')).includes("group-etsy"));
  for (const group of withEtsy) {
    assert.match(group, /data-etsy-link target="_blank" rel="noopener"/);
    assert.ok(!/group-etsy[\s\S]*sponsored/.test(group));
  }
});
