/*
  POST /api/click: one outbound Amazon click, beaconed by main.js.

  Writes a data point to the Workers Analytics Engine dataset bound as
  CLICKS (Pages project → Settings → Bindings). Without the binding the click
  is accepted and dropped, so a missing binding never shows up as page errors.
*/
import { clickDataPoint } from "../../clicks.js";

const MAX_BODY = 2048;

export async function onRequestPost({ request, env }) {
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });

  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }

  const point = clickDataPoint(body);
  if (!point) return new Response(null, { status: 400 });

  env.CLICKS?.writeDataPoint(point);
  return new Response(null, { status: 204 });
}
