import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import type { ArchitectureDiagram } from "@brand/core/architecture";
import { renderArchitectureSlide } from "@brand/core/layouts";
import { architecture, architectureRefs, brandForLayouts, layouts } from "../brand";
import { saveBlob } from "../components/InfographicGallery";
import { useCopy } from "../components/ui";
import { savePptx } from "../pptx";

type Opened = { diagram: ArchitectureDiagram; icons?: Record<string, unknown> };

/** The diagram inside a link made by the MCP tool export_architecture_pptx: gzip, base64url. */
async function unpack(packed: string): Promise<Opened> {
  const bytes = Uint8Array.from(atob(packed.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
const show = (d: unknown) => JSON.stringify(d, null, 2);

/** Open a diagram from a link or from its data, preview it as a slide and download it for PowerPoint. Nothing leaves the browser. */
export function OpenDiagram() {
  const { hash } = useLocation(), { copied, copy } = useCopy();
  const [data, setData] = useState(() => (hash ? "" : show(architectureRefs[0].sample)));
  const [icons, setIcons] = useState<Record<string, unknown>>();
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!hash) return;
    unpack(hash.slice(1)).then(
      (o) => { setIcons(o.icons); setData(show(o.diagram)); setProblem(""); },
      () => { setData(""); setProblem("This link is incomplete or damaged. Ask Claude for the diagram data and paste it below."); }
    );
  }, [hash]);

  const opened = useMemo(() => {
    if (!data.trim()) return {};
    try {
      const input = JSON.parse(data), { size, artboard, ratio, description, ...diagram } = (input.diagram ? { title: input.title, ...input.diagram } : input) as ArchitectureDiagram;
      const all = { ...architecture.icons, ...icons };
      return { diagram, all, svg: renderArchitectureSlide(layouts, diagram, brandForLayouts, { icons: all }) };
    } catch (e) {
      return { error: e instanceof SyntaxError ? `This is not complete diagram data: ${e.message}` : (e as Error).message };
    }
  }, [data, icons]);

  const { diagram, svg } = opened, error = problem && !data ? problem : opened.error, theme = diagram?.theme ?? "light";
  const name = (diagram?.title ?? "diagram").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "diagram";
  const actions: [string, () => void][] = diagram && svg ? [
    ["Download PowerPoint", () => void savePptx(diagram, `${name}.pptx`, opened.all).catch((e: Error) => { setProblem(e.message); setData(""); })],
    ["Download SVG", () => saveBlob(new Blob([svg], { type: "image/svg+xml" }), `${name}.svg`)],
    [copied === "data" ? "Copied" : "Copy data", () => copy(show(diagram), "data")],
  ] : [];

  return (
    <>
      <header className="pagehead">
        <h1 className="type-display-small-medium">Open a diagram</h1>
        <p className="type-body-medium-regular muted lead">Preview an architecture diagram and download it as a PowerPoint slide you can edit. The diagram stays in your browser and is not uploaded.</p>
      </header>
      <div className="arch-part">
        {error && <p className="type-body-medium-regular diagram-error" role="alert">{error}</p>}
        {svg && (
          <article className="chartcard">
            <header className="chartcard-head">
              <h2 className="type-heading-small-medium">{diagram!.title.replace(/[{}]/g, "")}</h2>
              <div className="chips">
                {Object.entries(architecture.themes).map(([k, t]) => <button key={k} className={theme === k ? "on" : ""} aria-pressed={theme === k} onClick={() => setData(show({ ...diagram, theme: k }))}>{t.label}</button>)}
              </div>
            </header>
            <div className="chartcard-art"><div className="chart-svg arch-svg" dangerouslySetInnerHTML={{ __html: svg }} /></div>
            <div className="chartcard-actions three">{actions.map(([label, run]) => <button key={label} onClick={run}>{label}</button>)}</div>
          </article>
        )}
        <h2 className="type-heading-small-medium">In PowerPoint</h2>
        <ul className="rules small">
          <li>Click a box to change its text. Drag a box, and its lines follow.</li>
          <li>Install the free fonts <a href="https://fonts.google.com/specimen/Inter">Inter</a> and <a href="https://fonts.google.com/specimen/TASA+Orbiter">TASA Orbiter</a> first. Without them PowerPoint uses another font.</li>
          <li>Changes in PowerPoint stay in that file. To reuse the diagram here or in Claude, keep its data with Copy data.</li>
        </ul>
        <h2 className="type-heading-small-medium">Diagram data</h2>
        <p className="type-body-medium-regular muted">Ask Claude for the data of a diagram, or use Copy data on any example, and paste it here. The preview changes as you type.</p>
        <textarea className="diagram-data" aria-label="Diagram data" spellCheck={false} value={data} onChange={(e) => { setData(e.target.value); setProblem(""); }} />
      </div>
    </>
  );
}
