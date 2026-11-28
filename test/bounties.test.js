import { test } from "node:test";
import assert from "node:assert/strict";
import { BOUNTIES, PLACEMENTS, bountyUrl, bountyCountFor, placementBounty, placementGuide, renderBountyCallout } from "../bounties.js";
import { collections } from "../products.js";
import { amazonTagFor } from "../site.js";
import { clickProperties } from "../clicks.js";

test("every placement names a real guide and a real bounty", () => {
  for (const key of Object.keys(PLACEMENTS)) {
    const bounty = placementBounty(key);
    const guide = placementGuide(key);
    assert.ok(collections[guide], `unknown guide "${guide}"`);
    assert.ok(BOUNTIES[bounty], `unknown bounty "${bounty}"`);
  }
});

test("bounty links go to Amazon's listed landing page with the guide's tag", () => {
  for (const key of Object.keys(PLACEMENTS)) {
    const bounty = placementBounty(key);
    const guide = placementGuide(key);
    const url = new URL(bountyUrl(bounty, guide));
    const listed = new URL(BOUNTIES[bounty].url);
    assert.equal(url.origin + url.pathname, listed.origin + listed.pathname);
    assert.equal(url.searchParams.get("tag"), amazonTagFor(guide));
  }
});

test("a rendered callout is a sponsored, tracked, disclosed link", () => {
  const html = renderBountyCallout("holiday-gifts");
  assert.match(html, /rel="sponsored nofollow noopener"/);
  assert.match(html, /data-amazon-bounty="prime-trial"/);
  assert.match(html, /Paid link/);
  assert.ok(html.includes(`tag=${amazonTagFor("holiday-gifts")}"`));
});

test("a guide's second callout is credited to that guide", () => {
  assert.equal(bountyCountFor("holiday-gifts"), 2);
  const html = renderBountyCallout("holiday-gifts-audible-gift");
  assert.match(html, /data-amazon-bounty="audible-gift"/);
  assert.ok(html.includes(`tag=${amazonTagFor("holiday-gifts")}"`));
});

test("a guide with a marker but no placement fails the build loudly", () => {
  assert.throws(() => renderBountyCallout("dog-lover-gifts"), /PLACEMENTS has no entry/);
});

test("a placement can reword the callout but keeps the program's link and eligibility line", () => {
  const html = renderBountyCallout("first-apartment-tools");
  assert.match(html, /Free shipping on the next thing that breaks/);
  assert.match(html, /data-amazon-bounty="prime-young-adult-trial"/);
  assert.ok(html.includes("https://www.amazon.com/joinyoungadult?tag="));
  assert.ok(html.includes(BOUNTIES["prime-young-adult-trial"].fine));
});

test("bounty copy offers the reader no incentive for signing up", () => {
  const overrides = Object.values(PLACEMENTS).filter(p => typeof p === "object");
  for (const b of [...Object.values(BOUNTIES), ...overrides]) {
    const text = `${b.heading ?? ""} ${b.body ?? ""} ${b.cta ?? ""}`.toLowerCase();
    assert.doesNotMatch(text, /\b(gift card|reward|bonus|giveaway|enter to win|support (me|this site))\b/);
  }
});

test("a bounty click reports as kind bounty, named by its program", () => {
  assert.deepEqual(
    clickProperties("https://www.amazon.com/prime?tag=bwfholiday-20", "/holiday-gifts", { amazonBounty: "prime-trial" }),
    { guide: "holiday-gifts", kind: "bounty", item: "prime-trial", position: null }
  );
});
