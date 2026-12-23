// How architecture diagrams fill a slide, pass through zones and take full height. Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArchitecture, architecturePen, drawArchitecture, planArchitecture, renderArchitecture, validateArchitecture } from "../architecture.js";
import { renderArchitectureSlide, renderSlide } from "../layouts.js";
import { chartContext } from "../charts.js";

const json = (f) => JSON.parse(readFileSync(new URL(`../../../brand/${f}`, import.meta.url), "utf8"));
const spec = assembleArchitecture({ architecture: json("architecture.json"), illustrations: json("architecture-illustrations.json"), logo: json("logo.json"), technologies: json("technologies.json") });
const brand = { color: json("color.json"), typo: json("typography.json"), logo: json("logo.json"), foundations: json("foundations.json"), charts: { dataviz: json("data-viz.json") }, architecture: spec };
const layouts = json("layouts.json"), ctx = chartContext({ color: brand.color, typo: brand.typo, dataviz: brand.charts.dataviz, foundations: brand.foundations });

const N = (id, o) => ({ id, title: id.toUpperCase(), ...o }), Z = (id, children, o) => ({ id, title: id.toUpperCase(), kind: "zone", children, ...o });
const slide = (d) => renderArchitectureSlide(layouts, { title: "Test", ...d }, brand);
const attr = (svg, name) => svg.match(new RegExp(`data-${name}="([^"]*)"`))?.[1];
const report = (svg) => ({ w: attr(svg, "fill-width"), h: attr(svg, "fill-height"), hint: attr(svg, "layout-hint") });
/** Elements and lines with their positions, at normal size. */
const draw = (d, [w, h] = []) => {
  const pen = architecturePen(spec, ctx, {}), body = planArchitecture(pen, { title: "Test", ...d });
  if (w) { body.root.w = w; body.root.h = h; }
  const all = drawArchitecture(pen, body, 0, 0, body.root.w, body.root.h);
  return { all, links: body.links };
};
const errors = (d) => validateArchitecture(spec, { title: "Test", ...d }).join("\n");
/** Whether a line has a part inside a box. */
const crosses = (l, b) => l.pts.slice(1).some(([x, y], i) => { const [px, py] = l.pts[i]; return Math.min(x, px) < b.x + b.w && Math.max(x, px) > b.x && Math.min(y, py) < b.y + b.h && Math.max(y, py) > b.y; });
const list = (n, o) => Array.from({ length: n }, (_, i) => N(`n${i}`, o));

test("a long row reports too-wide, a long column too-tall", () => {
  const wide = report(slide({ layout: "row", children: list(6) })), tall = report(slide({ layout: "column", children: list(9) }));
  assert.ok(+wide.w >= 0.9 && +wide.h < 0.85, JSON.stringify(wide));
  assert.equal(wide.hint, "too-wide: stack a row into a column");
  assert.ok(+tall.h >= 0.85 && +tall.w < 0.9, JSON.stringify(tall));
  assert.equal(tall.hint, "too-tall: spread a column into a row");
});

test("a diagram that meets both targets has no hint", () => {
  const grid = Array.from({ length: 28 }, (_, i) => N(`n${i}`, { col: (i % 4) + 1, row: Math.floor(i / 4) + 1, width: 304 }));
  const r = report(slide({ children: [Z("zone", grid, { layout: "grid" })] }));
  assert.ok(+r.w >= 0.9 && +r.h >= 0.85, JSON.stringify(r));
  assert.equal(r.hint, undefined);
});

test("the fill values match the drawing: diagram size over the usable area, 2 decimals", () => {
  // One zone, so its rectangle is the whole diagram. The slide area is 1820 px wide, less the outline.
  const svg = slide({ children: [Z("zone", list(3), { layout: "row" })] }), r = report(svg);
  const scale = +svg.match(/scale\(([\d.]+)\)"? data-smallest/)[1], body = svg.slice(svg.indexOf("data-fill-width"));
  const [, w, h] = body.match(/<rect[^>]*? width="([\d.]+)" height="([\d.]+)"/), divider = +body.match(/<line x1="0" y1="([\d.]+)"/)[1];
  assert.match(r.w, /^\d\.\d\d$/); assert.match(r.h, /^\d\.\d\d$/);
  assert.ok(Math.abs(+r.w - (w * scale) / 1818) <= 0.01, `${r.w} for ${w} × ${scale}`);
  const headerGap = +brand.foundations.spacing.steps.find((x) => x.token === spec.layout.headerGap).value;
  // The area ends at the space above the legend line, on the 8 px grid.
  const area = Math.floor((divider - headerGap - 1) / 8) * 8;
  assert.ok(Math.abs(+r.h - (h * scale) / area) <= 0.01, `${r.h} for ${h} × ${scale} in ${area}`);
});

test("deck-architecture-01 reports the same as size slide; documents report nothing", () => {
  const d = { title: "Test", layout: "row", children: list(6) }, html = renderSlide(layouts, layouts.families.flatMap((f) => f.templates ?? []).concat(layouts.templates ?? []).find((t) => t.id === "deck-architecture-01"), { diagram: d }, brand);
  assert.deepEqual(report(html), report(slide(d)));
  assert.ok(html.includes("data-smallest-text"));
  assert.ok(!/data-(fill|layout)/.test(renderArchitecture(spec, d, ctx)));
});

const three = (o, mid = [N("b")]) => ({ layout: "row", children: [Z("left", [N("a")]), Z("dmz", mid), Z("right", [N("c")])], connectors: [{ from: "a", to: "c", ...o }] });

test("without through a line goes around a zone; with through it crosses it, past nodes and title", () => {
  const around = draw(three({}, [N("b"), N("b2")]), [1400, 700]), over = draw(three({ through: ["dmz"] }, [N("b"), N("b2")]), [1400, 700]);
  assert.ok(!crosses(around.links[0], around.all.dmz), "goes around by default");
  const [l] = over.links, z = over.all.dmz;
  assert.ok(crosses(l, z), "crosses the zone");
  for (const id of ["b", "b2"]) assert.ok(!crosses(l, over.all[id]), `avoids ${id}`);
  assert.ok(!crosses(l, { x: z.x + 8, y: z.y + 8, w: 40, h: z.head - 16 }), "avoids the title");
});

test("through really crosses the zone, also when going around is shorter", () => {
  const d = three({ through: ["dmz"] });
  d.children[2] = Z("right", [N("c"), N("c2"), N("c3")]);
  for (const layout of ["row", "column"]) for (const o of [{}, { height: "full" }]) {
    const { all, links: [l] } = draw({ ...d, layout, children: [d.children[0], { ...d.children[1], ...(layout === "row" && o) }, d.children[2]] }, [1400, 900]);
    const z = all.dmz, at = `${layout} ${JSON.stringify(o)}`;
    assert.ok(crosses(l, z) && !crosses(l, all.b), at);
    // In on one side and out on the opposite one: a stretch of the line spans the zone.
    const [k, size] = layout === "row" ? ["x", "w"] : ["y", "h"], i = layout === "row" ? 0 : 1, held = l.pts.filter((p) => p[1 - i] > z[i ? "x" : "y"] && p[1 - i] < z[i ? "x" : "y"] + z[i ? "w" : "h"]).map((p) => p[i]);
    assert.ok(Math.min(...held) <= z[k] && Math.max(...held) >= z[k] + z[size], `${at}: from side to side`);
  }
});

test("through is checked", () => {
  assert.equal(errors(three({ through: ["dmz"] })), "");
  assert.match(errors(three({ through: "dmz" })), /list of group ids/);
  assert.match(errors(three({ through: ["nope"] })), /not a group/);
  assert.match(errors(three({ through: ["b"] })), /not a group/);
  assert.match(errors(three({ through: ["left"] })), /holds one end/);
  assert.match(errors({ ...three({ through: ["dmz"] }), routing: "straight" }), /rounded or square/);
});

test("height full makes zones in one grid row equally tall; others keep hugging", () => {
  const zones = (height) => ({ layout: "grid", children: [Z("one", [N("a")], { col: 1, row: 1, ...height }), Z("two", [N("b"), N("c"), N("d")], { col: 2, row: 1, ...height }), Z("three", [N("e")], { col: 3, row: 1 })] });
  const hug = draw(zones({})).all, full = draw(zones({ height: "full" })).all;
  assert.ok(hug.one.h < hug.two.h);
  assert.equal(full.one.h, full.two.h); assert.equal(full.one.y, full.two.y);
  assert.equal(full.three.h, hug.three.h);
  assert.ok(full.a.y >= full.one.y + full.one.head && full.a.y + full.a.h <= full.one.y + full.one.h, "content stays inside");
});
