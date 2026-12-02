import { amazonTagFor } from "./site.js";
import { travelEssentials } from "./guides/travel-essentials.js";
import { dogGifts } from "./guides/flight-attendant-dog-gifts.js";
import { classroomEssentials } from "./guides/elementary-classroom-essentials.js";
import { dogLoverGifts } from "./guides/dog-lover-gifts.js";
import { studentPilotGifts } from "./guides/student-pilot-gifts.js";
import { firstApartmentTools } from "./guides/first-apartment-tools.js";
import { holidayGifts } from "./guides/holiday-gifts.js";
import { retroClassroomDecor } from "./guides/retro-classroom-decor.js";
import { penPalStarterKit } from "./guides/pen-pal-starter-kit.js";
import { adventureTravelEssentials } from "./guides/adventure-travel-essentials.js";
import { cozyFallFinds } from "./guides/cozy-fall-finds.js";
import { whimsicalKitchenFinds } from "./guides/whimsical-kitchen-finds.js";
import { hotelRoomEssentials } from "./guides/hotel-room-essentials.js";
import { firstSoloFlightGifts } from "./guides/first-solo-flight-gifts.js";
import { checkridePrepGifts } from "./guides/checkride-prep-gifts.js";
import { newPrivatePilotGifts } from "./guides/new-private-pilot-gifts.js";

export const collections = {
  "travel-essentials": travelEssentials,
  "flight-attendant-dog-gifts": dogGifts,
  "elementary-classroom-essentials": classroomEssentials,
  "dog-lover-gifts": dogLoverGifts,
  "student-pilot-gifts": studentPilotGifts,
  "first-apartment-tools": firstApartmentTools,
  "holiday-gifts": holidayGifts,
  "retro-classroom-decor": retroClassroomDecor,
  "pen-pal-starter-kit": penPalStarterKit,
  "adventure-travel-essentials": adventureTravelEssentials,
  "cozy-fall-finds": cozyFallFinds,
  "whimsical-kitchen-finds": whimsicalKitchenFinds,
  "hotel-room-essentials": hotelRoomEssentials,
  "first-solo-flight-gifts": firstSoloFlightGifts,
  "checkride-prep-gifts": checkridePrepGifts,
  "new-private-pilot-gifts": newPrivatePilotGifts
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Amazon's price facet is expressed in cents on the rh (refinement) parameter:
// p_36:-4000 means "no lower bound, at most $40.00". Guides that make a price
// claim in their title set maxPrice per item so the link honors the claim.
export function amazonUrl(query, maxPrice, tag) {
  const url = new URL("https://www.amazon.com/s");
  url.searchParams.set("k", query);
  if (maxPrice) url.searchParams.set("rh", `p_36:-${Math.round(maxPrice * 100)}`);
  if (tag) url.searchParams.set("tag", tag);
  return url.toString();
}

// An ASIN is the 10-character product ID in an Amazon URL, after /dp/.
const ASIN_PATTERN = /^[A-Z0-9]{10}$/;

export function amazonProductUrl(asin, tag) {
  if (!ASIN_PATTERN.test(asin)) {
    throw new Error(`amazonProductUrl: "${asin}" is not a valid ASIN (10 uppercase letters or digits).`);
  }
  const url = new URL(`https://www.amazon.com/dp/${asin}`);
  if (tag) url.searchParams.set("tag", tag);
  return url.toString();
}

// An item with an asin links straight to that product; an item without one
// falls back to a search for its query. Keep the query on every item, so a
// delisted product can go back to a search by deleting its asin. On a guide
// that makes a price claim, maxPrice only caps the search fallback: an item
// with an asin must be checked against the claim by hand.
export function productUrl(item, tag) {
  return item.asin ? amazonProductUrl(item.asin, tag) : amazonUrl(item.query, item.maxPrice, tag);
}

// Guides organized by who each gift is for. Their cards render as one headed
// group per category, in data order, instead of one flat grid. Every other
// guide keeps the flat grid. A grouped guide's page uses the
// "product-groups" container class rather than "product-grid".
export const GROUPED_GUIDES = new Set(["holiday-gifts"]);

// A bounty callout that sits after a grouped guide's first group rather than
// before the list, keyed by guide. The value is the callout's placement key
// in bounties.js. The grid emits the empty marker and the build fills it in,
// because vite.config.js fills product grids before bounty callouts.
export const CALLOUT_AFTER_FIRST_GROUP = { "holiday-gifts": "holiday-gifts" };

// "for the dog lover" -> "for-the-dog-lover". The jump nav links to this id.
export function groupId(category) {
  return String(category).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function splitLead(text) {
  const at = text.search(/(?<=[.!?])\s+(?=[A-Z"“])/);
  return at === -1 ? [text, ""] : [text.slice(0, at), text.slice(at).trim()];
}

function renderCard(item, index, tag) {
  // The accessible name starts with the visible text (WCAG 2.5.3) so voice users can say what they see.
  const label = item.asin ? `View on Amazon: ${item.name}` : `See options on Amazon: ${item.name}`;
  const text = item.asin ? "View on Amazon" : "See options on Amazon";
  // Phones show one gift per screen when every card is fully expanded, so the
  // card leads with the first sentence of the reason and folds the rest.
  const [lead, rest] = splitLead(item.reason);
  return `
    <article class="product-card" id="item-${index + 1}" data-category="${escapeHtml(item.category)}">
      <div class="product-meta">
        <span class="product-number" aria-hidden="true">${index + 1}</span>${item.madeToOrder ? `
        <span class="product-flag">Made to order: order first</span>` : ""}
      </div>
      <h3>${escapeHtml(item.name)}</h3>
      <p class="product-lead">${escapeHtml(lead)}</p>
      <details class="product-more">
        <summary>${rest ? "More and buying tips" : "Buying tips"}</summary>${rest ? `
        <p>${escapeHtml(rest)}</p>` : ""}
        <p class="product-tip"><strong>What to look for:</strong> ${escapeHtml(item.tip)}</p>
      </details>${!item.asin && item.checkFor ? `
      <p class="product-check"><strong>Check for:</strong> ${escapeHtml(item.checkFor)}</p>` : ""}
      <a class="button button-primary" href="${escapeHtml(productUrl(item, tag))}" target="_blank" rel="sponsored nofollow noopener" data-amazon-item="${escapeHtml(item.name)}" data-amazon-position="${index + 1}" aria-label="${escapeHtml(label)}">${text} <span aria-hidden="true">↗</span></a>
    </article>
  `.trim();
}

// Groups must be contiguous in the data: a category that reappears later
// would render as a second group with a duplicate heading id.
function groupItems(key, items) {
  const groups = [];
  items.forEach((item, index) => {
    const last = groups[groups.length - 1];
    if (last && last.category === item.category) {
      last.entries.push({ item, index });
      return;
    }
    if (groups.some(group => group.category === item.category)) {
      throw new Error(`renderProductGrid: "${key}" lists category "${item.category}" in two separate runs; keep each group's items together.`);
    }
    groups.push({ category: item.category, entries: [{ item, index }] });
  });
  return groups;
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function renderProductGrid(key) {
  const items = collections[key];
  const tag = amazonTagFor(key);
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error(
      `renderProductGrid: unknown collection "${key}". Registered keys: ${Object.keys(collections).join(", ")}.`
    );
  }
  if (!GROUPED_GUIDES.has(key)) {
    return items.map((item, index) => renderCard(item, index, tag)).join("");
  }
  const callout = CALLOUT_AFTER_FIRST_GROUP[key];
  return groupItems(key, items).map(({ category, entries }, groupIndex) => {
    const id = groupId(category);
    const after = groupIndex === 0 && callout ? `<div data-bounty-callout="${escapeHtml(callout)}"></div>` : "";
    return `
    <section class="product-group" aria-labelledby="${id}">
      <h2 id="${id}">${escapeHtml(capitalize(category))}</h2>
      <div class="product-trio">${entries.map(({ item, index }) => renderCard(item, index, tag)).join("")}</div>
    </section>${after}
  `.trim();
  }).join("");
}
