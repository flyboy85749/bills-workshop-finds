import { test } from "node:test";
import assert from "node:assert/strict";
import { clickDataPoint, sendClick, CLICK_EVENT, CLICK_ENDPOINT } from "../clicks.js";
import { onRequestPost } from "../functions/api/click.js";

const good = { event: CLICK_EVENT, guide: "holiday-gifts", kind: "product", item: "Kids' apron", position: 3 };

test("clickDataPoint maps a click to guide/kind/item blobs and a position double", () => {
  assert.deepEqual(clickDataPoint(good), {
    indexes: ["holiday-gifts"],
    blobs: ["holiday-gifts", "product", "Kids' apron"],
    doubles: [3]
  });
  assert.deepEqual(clickDataPoint({ ...good, kind: "list", position: null }).doubles, [-1]);
});

test("clickDataPoint rejects anything that is not a well-formed click", () => {
  for (const bad of [
    null,
    "x",
    { ...good, event: "pageview" },
    { ...good, guide: "../etc" },
    { ...good, kind: "ad" },
    { ...good, item: "" },
    { ...good, item: "x".repeat(201) },
    { ...good, item: "a\nb" },
    { ...good, position: 1.5 },
    { ...good, position: -2 },
    { ...good, position: undefined }
  ]) {
    assert.equal(clickDataPoint(bad), null, JSON.stringify(bad));
  }
});

test("sendClick beacons the event as JSON to the click endpoint", async () => {
  const sent = [];
  sendClick(CLICK_EVENT, { guide: "home", kind: "list", item: "abc", position: null }, {
    sendBeacon: (url, blob) => sent.push([url, blob])
  });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], CLICK_ENDPOINT);
  assert.equal(sent[0][1].type, "application/json");
  assert.deepEqual(JSON.parse(await sent[0][1].text()), {
    event: CLICK_EVENT, guide: "home", kind: "list", item: "abc", position: null
  });
  sendClick(CLICK_EVENT, {}, {}); // no sendBeacon: does nothing, does not throw
});

const post = body => new Request("https://x/api/click", { method: "POST", body });

test("the click endpoint writes valid clicks and refuses the rest", async () => {
  const points = [];
  const env = { CLICKS: { writeDataPoint: p => points.push(p) } };

  assert.equal((await onRequestPost({ request: post(JSON.stringify(good)), env })).status, 204);
  assert.equal(points.length, 1);
  assert.equal((await onRequestPost({ request: post("{"), env })).status, 400);
  assert.equal((await onRequestPost({ request: post(JSON.stringify({ ...good, kind: "ad" })), env })).status, 400);
  assert.equal((await onRequestPost({ request: post("x".repeat(3000)), env })).status, 413);
  assert.equal(points.length, 1);

  // Without the binding the click is accepted and dropped.
  assert.equal((await onRequestPost({ request: post(JSON.stringify(good)), env: {} })).status, 204);
});
