// The editable PowerPoint export: a complete file whose shapes, texts and connectors match the slide. Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArchitecture } from "../architecture.js";
import { renderArchitectureSlide } from "../layouts.js";
import { withLogos } from "../logos.js";
import { architecturePptx } from "../pptx.js";

const json = (f) => JSON.parse(readFileSync(new URL(`../../../brand/${f}`, import.meta.url), "utf8"));
const spec = assembleArchitecture({ architecture: json("architecture.json"), illustrations: json("architecture-illustrations.json"), logo: json("logo.json") });
const brand = { color: json("color.json"), typo: json("typography.json"), logo: json("logo.json"), foundations: json("foundations.json"), charts: { dataviz: json("data-viz.json") }, architecture: spec }, layouts = json("layouts.json");
const samples = spec.references.map((id) => json(`architecture/${id}.json`).sample);

/** Files of an uncompressed ZIP, by name. */
function unzip(bytes) {
  const v = new DataView(bytes.buffer), files = {}, dec = new TextDecoder();
  for (let p = 0; v.getUint32(p, true) === 0x04034b50; ) { const size = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), from = p + 30 + n; files[dec.decode(bytes.subarray(p + 30, from))] = dec.decode(bytes.subarray(from, from + size)); p = from + size; }
  return files;
}
const one = async (d, o) => unzip(await architecturePptx(layouts, [{ title: "Test", ...d }], brand, o));
const slide = async (d, o) => (await one(d, o))["ppt/slides/slide1.xml"];
const texts = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]);
const N = (id, o) => ({ id, title: id.toUpperCase(), ...o });

test("annotations change nothing in the picture", () => {
  const plain = (s) => s.replace(/<g data-(?:node|group|line|label|legend|ending|logo|title|lockup)="[^"]*">|<\/g>| data-(?:lh|more)="[^"]*"/g, "");
  for (const d of samples) assert.equal(plain(renderArchitectureSlide(layouts, d, brand, { annotate: true })), plain(renderArchitectureSlide(layouts, d, brand)), d.title);
});

test("every reference diagram gives one file with all its texts and attached lines", async () => {
  const files = unzip(await architecturePptx(layouts, samples, brand));
  samples.forEach((d, i) => {
    const xml = files[`ppt/slides/slide${i + 1}.xml`], found = texts(xml).join(" "), ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    const names = (list) => list.flatMap((e) => [e.title, ...(e.children ? names(e.children) : [])]).filter(Boolean);
    for (const n of names(d.children)) assert.ok(found.includes(n), `${d.title}: ${n}`);
    assert.equal(new Set(ids).size, ids.length, "shape ids are unique");
    for (const [, id] of xml.matchAll(/<a:(?:st|end)Cxn id="(\d+)"/g)) assert.ok(ids.includes(id));
    if (d.type !== "sequence") assert.ok((xml.match(/<a:stCxn/g) ?? []).length >= d.connectors.length, `${d.title}: lines attached`);
    assert.doesNotMatch(xml, /NaN|undefined|Infinity/);
  });
});

test("a box is one shape with its text inside", async () => {
  const xml = await slide({ children: [N("a", { title: "Pumps & <valves>", detail: "Two lines" }), N("b")] });
  const box = xml.match(/<p:sp>(?:(?!<\/p:sp>).)*Pumps &amp; &lt;valves&gt;<\/a:t>(?:(?!<\/p:sp>).)*<\/p:sp>/)[0];
  assert.match(box, /prst="roundRect"/);
  assert.deepEqual(texts(box), ["Pumps &amp; &lt;valves&gt;", "Two lines"]);
});

test("lines that share a side keep their own place on it", async () => {
  const xml = await slide({ children: [{ id: "g", title: "G", children: [N("a"), N("b"), N("c")] }, N("z")], connectors: ["a", "b", "c"].map((from) => ({ from, to: "z" })) });
  const ends = [...xml.matchAll(/<a:endCxn id="(\d+)" idx="(\d+)"/g)].map((m) => m.slice(1));
  assert.equal(new Set(ends.map((e) => e[0])).size, 1);
  assert.equal(new Set(ends.map((e) => e[1])).size, 3);
});

test("logos with gradients become pictures, others stay shapes", async () => {
  const d = { children: [N("a", { title: "Bruce AI", kind: "faclon" }), N("b", { title: "I/O Sense", kind: "faclon" })] }, asked = [];
  const files = await one(d, { raster: async (svg) => (asked.push(svg), new Uint8Array([1, 2, 3])) });
  assert.equal(asked.length, 1);
  assert.equal((files["ppt/slides/slide1.xml"].match(/<p:pic>/g) ?? []).length, 1);
  assert.ok("ppt/media/logo1-1.png" in files);
});

test("a logo from the web is fetched when needed, from known hosts only", async () => {
  const real = globalThis.fetch, asked = [], hosts = spec.logos.hosts, good = `https://${hosts[0]}/a.svg`;
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>', { headers: { "content-type": "image/svg+xml" } }); };
  try {
    const d = { title: "Test", children: [{ id: "g", title: "G", children: [N("a", { title: "AWS", logo: good }), N("b", { logo: good })] }, N("c", { icon: "erp", logo: "https://example.com/x.svg" }), N("d", { logo: "http://169.254.169.254/x.svg" })] };
    const { diagram, failed } = await withLogos(d, hosts), svg = renderArchitectureSlide(layouts, diagram, brand);
    assert.deepEqual(asked, [good]);
    assert.equal(failed.length, 2);
    assert.equal((svg.match(/<image href="data:image\/svg\+xml;base64,/g) ?? []).length, 2);
    assert.doesNotMatch(svg, /<script/);
    assert.equal(d.children[0].children[0].logo, good, "the data itself keeps the address");
    const files = await one(diagram, { raster: async () => new Uint8Array([1]) });
    assert.equal((files["ppt/slides/slide1.xml"].match(/<p:pic>/g) ?? []).length, 2);
  } finally { globalThis.fetch = real; }
});
