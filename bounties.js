import { amazonTagFor } from "./site.js";

/*
  Amazon Associates bounty callouts.

  A bounty pays a flat fee when a reader signs up for an Amazon program
  (a Prime or Audible free trial) through a tagged link, whether or not they
  buy anything. Associates Central → Promotions → Bounty Events lists the
  programs, their landing pages and rates.

  Rules that shape this file:
  - The link must point at the landing page Amazon lists for the program,
    with one of the account's tracking IDs as `tag`. Each callout uses the
    guide's own tracking ID, so Associates reports show which guide earned it.
  - No incentives: nothing here may offer the reader anything in return for
    signing up.
  - Trials only pay for readers who are eligible (usually: not already a
    member), so the copy says who the trial is for.

  A guide shows a callout when it is in PLACEMENTS and its page carries
  <div data-bounty-callout="guide-key"></div>, which the build fills in.
*/

export const BOUNTIES = {
  "audible-trial": {
    url: "https://www.amazon.com/hz/audible/mlp",
    label: "Audible free trial",
    eyebrow: "For the layover",
    heading: "Bring something to listen to",
    body:
      "A hotel room at the end of a long day has a bad TV and blackout curtains. An audiobook downloaded before the flight plays without Wi-Fi in the van, at the gate and with the lights off. If you have never been an Audible member, you can try it free first.",
    fine: "Free trial for new Audible members. Cancel before it ends and you are not charged.",
    cta: "Start an Audible free trial"
  },
  "prime-trial": {
    url: "https://www.amazon.com/prime",
    label: "Prime free trial",
    eyebrow: "Ordering late?",
    heading: "Shipping speed decides December",
    body:
      "Most of these gifts are only good if they arrive before the day. If you are not a Prime member, a free trial gets you Prime's faster free shipping on eligible items while you finish the list.",
    fine: "Free trial for eligible customers who are not current Prime members. Cancel before it ends and you are not charged.",
    cta: "Start a Prime free trial"
  },
  "prime-young-adult-trial": {
    url: "https://www.amazon.com/joinyoungadult",
    label: "Prime for Young Adults free trial",
    eyebrow: "If you are 18 to 24",
    heading: "Prime for Young Adults",
    body:
      "Amazon runs a version of Prime for people aged 18 to 24, priced below regular Prime and starting with a free trial.",
    fine: "For eligible customers aged 18 to 24 who are not current Prime members. Cancel before the trial ends and you are not charged.",
    cta: "Start a Prime for Young Adults trial"
  }
};

/*
  Which bounty each guide promotes. A guide not listed here shows none.
  A value is a bounty key, or { bounty, ...copy } to reword the callout for
  that guide's reader (eyebrow, heading, body, cta) while keeping the
  program's link, label and eligibility line.
*/
export const PLACEMENTS = {
  "hotel-room-essentials": "audible-trial",
  "travel-essentials": "audible-trial",
  "adventure-travel-essentials": "audible-trial",
  "holiday-gifts": "prime-trial",
  "first-apartment-tools": {
    bounty: "prime-young-adult-trial",
    eyebrow: "If you are 18 to 24",
    heading: "Free shipping on the next thing that breaks",
    body:
      "A first place runs on small, urgent orders: the plunger, the shower curtain rings, the extension cord you did not know you needed. Prime for Young Adults gets those delivered with Prime shipping at a lower price than regular Prime, and it starts with a free trial."
  },
  "student-pilot-gifts": {
    bounty: "prime-young-adult-trial",
    eyebrow: "If you are the student, and 18 to 24",
    heading: "Prime for Young Adults",
    body:
      "Training eats money, and the small things (a spare headset cable, a new kneeboard, another pack of fuel-sample cups) always seem to run out the week of a lesson. Prime for Young Adults gets you Prime shipping at a lower price than regular Prime, and it starts with a free trial."
  }
};

/** The bounty key a guide promotes, or undefined. */
export function placementBounty(guideKey) {
  const placement = PLACEMENTS[guideKey];
  return typeof placement === "string" ? placement : placement?.bounty;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The tagged landing-page URL for a bounty, credited to a guide. */
export function bountyUrl(bountyKey, guideKey) {
  const bounty = BOUNTIES[bountyKey];
  if (!bounty) throw new Error(`bountyUrl: unknown bounty "${bountyKey}"`);
  const url = new URL(bounty.url);
  url.searchParams.set("tag", amazonTagFor(guideKey));
  return url.toString();
}

/** The inner HTML of a guide's bounty callout. Throws for an unplaced guide. */
export function renderBountyCallout(guideKey) {
  const placement = PLACEMENTS[guideKey];
  const bountyKey = placementBounty(guideKey);
  if (!bountyKey) {
    throw new Error(
      `renderBountyCallout: guide "${guideKey}" has a data-bounty-callout marker but no entry in PLACEMENTS`
    );
  }
  if (!BOUNTIES[bountyKey]) {
    throw new Error(`renderBountyCallout: guide "${guideKey}" names unknown bounty "${bountyKey}"`);
  }
  // Only the reader-facing copy may be overridden, never the link or the eligibility line.
  const { eyebrow, heading, body, cta } = typeof placement === "object" ? placement : {};
  const b = { ...BOUNTIES[bountyKey], ...Object.fromEntries(
    Object.entries({ eyebrow, heading, body, cta }).filter(([, v]) => v !== undefined)
  ) };
  return `
    <aside class="bounty-callout" aria-label="${escapeHtml(b.label)}">
      <p class="eyebrow">${escapeHtml(b.eyebrow)}</p>
      <h2>${escapeHtml(b.heading)}</h2>
      <p>${escapeHtml(b.body)}</p>
      <a class="button button-primary" href="${escapeHtml(bountyUrl(bountyKey, guideKey))}" target="_blank" rel="sponsored nofollow noopener" data-amazon-bounty="${escapeHtml(bountyKey)}">${escapeHtml(b.cta)} <span aria-hidden="true">↗</span></a>
      <p class="bounty-fine">${escapeHtml(b.fine)} Paid link: I may earn a fee if you sign up.</p>
    </aside>
  `.trim();
}
