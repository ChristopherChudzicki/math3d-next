import { AI_VERDICTS } from "./ai.ts";
import {
  ROUTE_ORDER,
  tagNotes,
  VERDICT_KINDS,
  type Pair,
  type Route,
} from "./route.ts";

const HEADINGS: Record<Route, string> = {
  next_failed: "math3d-next failed to draw (math3d-react drew)",
  unexpected: "Differs, no intended difference applies",
  tagged: "Differs, an intended difference may apply",
  unstable: "Unstable capture",
  react_failed: "math3d-react failed to draw (math3d-next drew)",
  both_failed: "Both failed",
  taken_over:
    "Taken over: math3d-next serves a committed seed scene, not the translation; differences are expected",
  alike: "Alike",
};

/**
 * Model verdicts in review order, with any other verdict that found
 * math3d-next worse ("worse") after "unsure"; an unreviewed pair sorts last.
 */
const MODEL_ORDER = [
  "regression",
  "unsure",
  "worse",
  "react_wrong",
  ...AI_VERDICTS,
];
const modelRank = (p: Pair) => {
  if (!p.ai) return MODEL_ORDER.length;
  const { verdict, worse = [] } = p.ai.output;
  const rank = MODEL_ORDER.indexOf(verdict);
  return worse.length ? Math.min(rank, MODEL_ORDER.indexOf("worse")) : rank;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const img = (sha: string | undefined, label: string) =>
  sha
    ? `<figure><a href="images/${sha}.png" target="_blank"><img loading="lazy" src="images/${sha}.png" alt="${label}"></a><figcaption>${label}</figcaption></figure>`
    : `<figure class="none"><div>no image</div><figcaption>${label}</figcaption></figure>`;

export type AppLink = { label: string; url: (pair: Pair) => string };

const card = (p: Pair, appLinks: AppLink[]) => {
  const failure = (c: Pair["react"]) =>
    c && c.status !== "ok" ? `${c.status}${c.error ? `: ${c.error}` : ""}` : "";
  const facts = [
    `<b>${esc(p.entry.key)}</b>`,
    `views ${p.entry.weight}`,
    p.entry.groups.map(esc).join(", "),
    `pass 2: ${p.entry.pass2}`,
    p.diff
      ? `score ${p.diff.score.toFixed(3)}, area ${(p.diff.area * 100).toFixed(1)}%`
      : "",
    failure(p.react) && `react ${esc(failure(p.react))}`,
    failure(p.next) && `next ${esc(failure(p.next))}`,
    p.verdict
      ? `<span class="verdict">${p.verdict.verdict}: ${esc(p.verdict.note)}</span>`
      : "",
  ].filter(Boolean);
  const model = p.ai
    ? `<p class="model"><b>model: ${p.ai.output.verdict}</b>${p.ai.output.intended.length ? ` (${p.ai.output.intended.join(", ")})` : ""}${p.ai.output.differences.map((d) => `<br>· ${esc(d)}`).join("")}${(p.ai.output.worse ?? []).map((d) => `<br>· <b>worse:</b> ${esc(d)}`).join("")}</p>`
    : "";
  const notes = tagNotes(p.tags)
    .map((n) => `<li>${esc(n)}</li>`)
    .join("");
  const links = appLinks
    .map(
      (link) =>
        `<a href="${esc(link.url(p))}" target="_blank">${esc(link.label)}</a>`,
    )
    .join(" · ");
  const buttons = VERDICT_KINDS.map(
    (v) => `<button type="button" data-verdict="${v}">${v}</button>`,
  ).join("");
  return `<article data-id="${esc(p.id)}" data-key="${esc(p.entry.key)}" data-target="${esc(p.target)}">
<p>${facts.join(" · ")}</p>
<p class="links">${links}</p>
${model}
${notes ? `<ul class="tags">${notes}</ul>` : ""}
<div class="row">${img(p.react?.image, "math3d-react")}${img(p.next?.image, esc(p.target))}${img(p.diff?.heatmap, "difference")}</div>
<p class="judge">${buttons} <input type="text" placeholder="note" size="60"></p>
</article>`;
};

/**
 * Verdicts given on the page are kept in localStorage until downloaded as
 * JSON for `pass3 import-verdicts`.
 */
const SCRIPT = `
const STORE = "pass3-verdicts";
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const save = (v) => { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch {} };
let given = load();
const count = document.getElementById("count");
const idOf = (a) => a.dataset.key + "|" + a.dataset.id;
const paint = () => {
  document.querySelectorAll("article").forEach((a) => {
    const v = given[idOf(a)];
    a.querySelectorAll("button").forEach((b) => b.classList.toggle("on", !!v && b.dataset.verdict === v.verdict));
    if (v && document.activeElement !== a.querySelector("input")) a.querySelector("input").value = v.note;
  });
  count.textContent = Object.keys(given).length + " verdicts on this page";
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-verdict]");
  if (!b) return;
  const a = b.closest("article");
  given[idOf(a)] = { id: a.dataset.id, key: a.dataset.key, target: a.dataset.target, verdict: b.dataset.verdict, note: a.querySelector("input").value, at: new Date().toISOString() };
  save(given); paint();
});
document.addEventListener("input", (e) => {
  const a = e.target.closest("article");
  if (a && given[idOf(a)]) { given[idOf(a)].note = e.target.value; save(given); }
});
document.getElementById("download").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(Object.values(given), null, 1)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob); link.download = "verdicts.json"; link.click();
});
document.getElementById("clear").addEventListener("click", () => {
  if (confirm("Forget the verdicts given on this page?")) { given = {}; save(given); paint(); }
});
paint();
`;

/** A local review page; it holds scene keys and images, so it stays in db-snapshots. */
export const galleryHtml = (
  pairs: Pair[],
  { showAlike = false, appLinks = [] as AppLink[] } = {},
) => {
  const sections = ROUTE_ORDER.map((route) => {
    const group = pairs
      .filter((p) => p.route === route)
      .sort(
        (a, b) =>
          Number(!!a.verdict) - Number(!!b.verdict) ||
          modelRank(a) - modelRank(b) ||
          b.entry.weight - a.entry.weight,
      );
    if (!group.length) return "";
    const open = route !== "alike" || showAlike;
    const pending = group.filter((p) => !p.verdict).length;
    return `<details${open ? " open" : ""}><summary><h2>${HEADINGS[route]}: ${group.length} (${pending} without a verdict)</h2></summary>
${open ? group.map((p) => card(p, appLinks)).join("\n") : ""}
</details>`;
  }).join("\n");
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Pass 3 review</title>
<style>
body { font: 14px system-ui, sans-serif; margin: 16px; background: #fff; color: #111; }
article { border-top: 1px solid #ccc; padding: 8px 0; }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
figure { margin: 0; width: min(32vw, 420px); }
figure img { width: 100%; border: 1px solid #ddd; }
figure.none div { aspect-ratio: 4 / 3; background: #eee; display: grid; place-items: center; }
figcaption { font-size: 12px; color: #555; }
.links a { margin-right: 12px; font-weight: 600; }
.tags { margin: 4px 0; color: #555; font-size: 12px; }
.verdict { background: #eef; padding: 0 4px; }
.model { background: #fff6e0; padding: 4px; margin: 4px 0; }
.judge button { margin-right: 4px; }
.judge button.on { background: #0061be; color: #fff; }
.bar { position: sticky; top: 0; background: #fff; padding: 8px 0; border-bottom: 1px solid #ccc; z-index: 1; }
summary h2 { display: inline; font-size: 16px; }
</style></head><body>
<h1>Pass 3 review</h1>
<div class="bar"><span id="count"></span> · <button type="button" id="download">Download verdicts.json</button> <button type="button" id="clear">Forget them</button> · then <code>yarn pass3 import-verdicts --file …</code></div>
${sections}
<script>${SCRIPT}</script>
</body></html>
`;
};
