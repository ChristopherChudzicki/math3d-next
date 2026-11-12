import { ROUTE_ORDER, tagNotes, type Pair, type Route } from "./route.ts";

const HEADINGS: Record<Route, string> = {
  next_failed: "math3d-next failed to draw (math3d-react drew)",
  unexpected: "Differs, no intended difference applies",
  tagged: "Differs, an intended difference may apply",
  unstable: "Unstable capture",
  react_failed: "math3d-react failed to draw (math3d-next drew)",
  both_failed: "Both failed",
  alike: "Alike",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const img = (sha: string | undefined, label: string) =>
  sha
    ? `<figure><a href="images/${sha}.png" target="_blank"><img loading="lazy" src="images/${sha}.png" alt="${label}"></a><figcaption>${label}</figcaption></figure>`
    : `<figure class="none"><div>no image</div><figcaption>${label}</figcaption></figure>`;

const card = (p: Pair) => {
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
  const notes = tagNotes(p.tags)
    .map((n) => `<li>${esc(n)}</li>`)
    .join("");
  return `<article>
<p>${facts.join(" · ")}</p>
${notes ? `<ul class="tags">${notes}</ul>` : ""}
<div class="row">${img(p.react?.image, "math3d-react")}${img(p.next?.image, esc(p.target))}${img(p.diff?.heatmap, "difference")}</div>
</article>`;
};

/** A local review page; it holds scene keys and images, so it stays in db-snapshots. */
export const galleryHtml = (pairs: Pair[], { showAlike = false } = {}) => {
  const sections = ROUTE_ORDER.map((route) => {
    const group = pairs
      .filter((p) => p.route === route)
      .sort(
        (a, b) =>
          Number(!!a.verdict) - Number(!!b.verdict) ||
          b.entry.weight - a.entry.weight,
      );
    if (!group.length) return "";
    const open = route !== "alike" || showAlike;
    const pending = group.filter((p) => !p.verdict).length;
    return `<details${open ? " open" : ""}><summary><h2>${HEADINGS[route]}: ${group.length} (${pending} without a verdict)</h2></summary>
${open ? group.map(card).join("\n") : ""}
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
.tags { margin: 4px 0; color: #555; font-size: 12px; }
.verdict { background: #eef; padding: 0 4px; }
summary h2 { display: inline; font-size: 16px; }
</style></head><body>
<h1>Pass 3 review</h1>
${sections}
</body></html>
`;
};
