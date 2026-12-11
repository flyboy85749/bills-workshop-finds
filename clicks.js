/*
  Outbound Amazon click events.

  Pageviews say which guides get read. Clicks say which guides send people to
  Amazon, and that ratio is what separates "this guide needs traffic" from
  "this guide gets traffic and nobody acts on it". Amazon's own reports can
  only show what happened after the click.

  Each click is beaconed to /api/click, a Cloudflare Pages Function
  (functions/api/click.js) that writes it to Workers Analytics Engine as one
  "Amazon click" data point, so it can be broken down by any property below.
*/

export const CLICK_EVENT = "Amazon click";
export const CLICK_ENDPOINT = "/api/click";

const KINDS = new Set(["product", "list", "bounty"]);
const SLUG = /^[a-z0-9-]{1,64}$/;
// Product names are prose ("Snuffle mat", "Kids' apron"), so items only need
// to be short and free of control characters.
const ITEM = /^[^\p{Cc}]{1,200}$/u;

// link.amazon is Amazon's newer shortlink domain, used alongside amzn.to.
const SHORTLINK_HOSTS = new Set(["amzn.to", "www.amzn.to", "link.amazon"]);
const AMAZON_HOSTS = new Set(["amazon.com", "www.amazon.com", ...SHORTLINK_HOSTS]);

/**
 * The guide a page belongs to, from its clean URL path.
 * "/student-pilot-gifts" → "student-pilot-gifts", "/" → "home".
 */
export function guideFromPath(pathname) {
  const slug = pathname.replace(/\.html$/, "").replace(/^\/+|\/+$/g, "");
  return slug || "home";
}

/**
 * Event properties for a click on `href`, or null when it is not an Amazon
 * link and nothing should be sent.
 *
 * `dataset` is the link's data-* attributes. Product buttons carry
 * data-amazon-item and data-amazon-position (set in renderProductGrid); bounty
 * callouts carry data-amazon-bounty (set in renderBountyCallout); the
 * hand-written "Shop my list" shortlinks carry neither and are recorded as
 * a list click.
 */
export function clickProperties(href, pathname, dataset = {}) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!AMAZON_HOSTS.has(url.hostname)) return null;

  const guide = guideFromPath(pathname);

  // Bounty callouts (bounties.js) link to a program's sign-up page.
  if (dataset.amazonBounty !== undefined) {
    return { guide, kind: "bounty", item: dataset.amazonBounty, position: null };
  }

  if (dataset.amazonItem !== undefined) {
    const position = Number(dataset.amazonPosition);
    return {
      guide,
      kind: "product",
      item: dataset.amazonItem,
      position: Number.isInteger(position) ? position : null
    };
  }

  // A shortlink's code is the only stable name a list has, and it is what
  // Amazon's link reports show too.
  const item = SHORTLINK_HOSTS.has(url.hostname) ? url.pathname.slice(1) : "other";
  return { guide, kind: "list", item, position: null };
}

/**
 * Wire one delegated listener to the document.
 *
 * `auxclick` covers a middle-click into a new tab, which a plain `click`
 * listener never sees; that is a common way to open a product from a list.
 * Each link opens in a new tab already, so this page is still alive to send
 * the event and nothing needs to delay navigation.
 */
export function trackAmazonClicks(doc, track) {
  const handler = event => {
    if (event.type === "auxclick" && event.button !== 1) return;
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link) return;
    const properties = clickProperties(link.href, doc.location.pathname, link.dataset);
    if (properties) track(CLICK_EVENT, properties);
  };
  doc.addEventListener("click", handler);
  doc.addEventListener("auxclick", handler);
}

/**
 * Send one click to CLICK_ENDPOINT. sendBeacon survives the page being
 * backgrounded by the new tab, and needs no response.
 */
export function sendClick(name, properties, nav = globalThis.navigator) {
  if (!nav?.sendBeacon) return;
  const body = JSON.stringify({ event: name, ...properties });
  nav.sendBeacon(CLICK_ENDPOINT, new Blob([body], { type: "application/json" }));
}

/**
 * The Analytics Engine data point for a beaconed click body, or null when the
 * body is not a well-formed click event. The endpoint is public, so this is
 * the only gate on what reaches the dataset.
 *
 * blob1 guide, blob2 kind, blob3 item; double1 position (-1 when none).
 */
export function clickDataPoint(body) {
  if (!body || typeof body !== "object") return null;
  const { event, guide, kind, item, position } = body;
  if (event !== CLICK_EVENT) return null;
  if (typeof guide !== "string" || !SLUG.test(guide)) return null;
  if (!KINDS.has(kind)) return null;
  if (typeof item !== "string" || !ITEM.test(item)) return null;
  if (position !== null && !(Number.isInteger(position) && position >= 0 && position < 1000)) return null;
  return {
    indexes: [guide],
    blobs: [guide, kind, item],
    doubles: [position ?? -1]
  };
}
