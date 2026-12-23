import { useState } from "react";
import { Link } from "react-router-dom";
import { renderArchitecture } from "@brand/core/architecture";
import { iconSvg } from "@brand/core/icons";
import { renderArchitectureSlide } from "@brand/core/layouts";
import { architecture, brandForLayouts, layouts, architectureFigure, architectureRefs, chartCtx, iconDefaultHex } from "../brand";
import { savePng, savePptx, saveSvg } from "../diagramFiles";
import { Details, useCopy } from "./ui";

/** Reference diagrams, drawn live from their sample data in either theme. */
function ArchitectureGallery() {
  return (
    <>
      <p className="type-body-medium-regular muted">Download any diagram as PowerPoint, PNG or SVG. The PowerPoint slide can be edited: text, boxes and lines. For your own diagram, ask Claude, or <Link to="/diagram">open it here</Link>.</p>
      <div className="charts">{architectureRefs.map((r) => <DiagramCard key={r.id} id={r.id} />)}</div>
    </>
  );
}

/** Diagrams are never enlarged, and tall ones shrink to fit the screen; "Open full size" shows them at 100%. */
const MAX_HEIGHT = 640;

function DiagramCard({ id }: { id: string }) {
  const ref = architectureRefs.find((r) => r.id === id)!;
  const [theme, setTheme] = useState("light");
  const [format, setFormat] = useState<"document" | "slide">("document");
  const { copied, copy } = useCopy();
  const svg = format === "slide" ? renderArchitectureSlide(layouts, { ...ref.sample, theme }, brandForLayouts) : renderArchitecture(architecture, { ...ref.sample, theme }, chartCtx);
  const [w, h] = svg.match(/viewBox="0 0 (\S+) ([^"]+)"/)!.slice(1).map(Number);
  const file = () => new Blob([svg], { type: "image/svg+xml" });
  const name = `${ref.id}-${format === "slide" ? "slide-" : ""}${theme}`;
  const [failed, setFailed] = useState("");
  const save = (key: string, file: Promise<void>) => { setFailed(""); file.catch(() => setFailed(key)); };
  const actions: [string, string, () => void][] = [
    ["Open full size", "open", () => { const url = URL.createObjectURL(file()); window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60000); }],
    ["Download PowerPoint", "pptx", () => save("pptx", savePptx({ ...ref.sample, theme }, `${ref.id}-${theme}.pptx`))],
    ["Download PNG", "png", () => save("png", savePng(svg, `${name}.png`))],
    ["Download SVG", "download", () => saveSvg(svg, `${name}.svg`)],
    ["Copy SVG", "svg", () => copy(svg, "svg")],
  ];
  return (
    <article className="chartcard">
      <header className="chartcard-head">
        <div>
          <span className="label">{ref.id}</span>
          <h3 className="type-heading-small-medium">{ref.title}</h3>
        </div>
        <div className="chips">
          {([["document", "Document"], ["slide", "Slide 16:9"]] as const).map(([k, label]) => (
            <button key={k} className={format === k ? "on" : ""} aria-pressed={format === k} onClick={() => setFormat(k)}>{label}</button>
          ))}
          <span className="chips-sep" aria-hidden />
          {Object.entries(architecture.themes).map(([k, t]) => (
            <button key={k} className={theme === k ? "on" : ""} aria-pressed={theme === k} onClick={() => setTheme(k)}>{t.label}</button>
          ))}
        </div>
      </header>
      <div className="chartcard-art">
        <div className="chart-svg arch-svg" style={{ maxWidth: Math.min(w, (w / h) * MAX_HEIGHT) }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <Details>
        <div className="chartcard-body">
          <div><span className="label">Use it to</span><p className="type-body-medium-regular">{ref.whenToUse}</p></div>
          {ref.notFor && <div><span className="label">Not for</span><p className="type-body-medium-regular">{ref.notFor}</p></div>}
        </div>
      </Details>
      <div className="chartcard-actions five">
        {actions.map(([label, key, run]) => <button key={key} onClick={run}>{copied === key ? "Copied" : failed === key ? "Failed, try again" : label}</button>)}
      </div>
    </article>
  );
}

type Topic = (typeof architecture.guide)[number];

const Figure = ({ id, caption, kind, wide }: { id: string; caption?: string; kind?: "do" | "dont"; wide?: boolean }) => (
  <figure className={`arch-fig${wide ? " wide" : ""}${kind ? ` ${kind}` : ""}`}>
    <div dangerouslySetInnerHTML={{ __html: architectureFigure(id) }} />
    {caption && <figcaption className="type-body-small-regular">{kind === "do" && <strong>Do</strong>}{caption}</figcaption>}
  </figure>
);

/** One topic of the guide from architecture.json: text, tables, figures and terms. */
export function ArchitectureGuide({ topic }: { topic: Topic }) {
  return (
    <>
      {topic.parts.map((p, i) => (
        <div key={i} className="arch-part">
          {p.title && <h3 className="type-heading-small-medium">{p.title}</h3>}
          {p.text.map((t) => <p key={t} className="type-body-medium-regular muted">{t}</p>)}
          {p.points && <ul className="rules small">{p.points.map((t) => <li key={t}>{t}</li>)}</ul>}
          {p.examples && <ArchitectureGallery />}
          {p.table && (
            <div className="arch-tablewrap">
              <table className="arch-table type-body-medium-regular">
                <thead><tr>{p.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{p.table.rows.map((r) => <tr key={r[0]}>{r.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          {p.figures && <div className="arch-figs">{p.figures.map((f) => <Figure key={f.id} {...f} />)}</div>}
          {p.terms && (
            <div className="arch-terms">
              {p.terms.map((t) => (
                <div key={t.term} className="arch-term">
                  <div><h3 className="type-body-medium-semibold">{t.term}</h3><p className="type-body-medium-regular muted">{t.text}</p></div>
                  <Figure id={t.figure} />
                </div>
              ))}
            </div>
          )}
          {p.slide && <div className="arch-fig wide"><div dangerouslySetInnerHTML={{ __html: renderArchitectureSlide(layouts, architectureRefs.find((r) => r.id === p.slide)!.sample, brandForLayouts) }} /></div>}
          {p.icons && <ArchitectureIcons />}
          {p.illustrations && <ArchitectureIllustrations />}
        </div>
      ))}
    </>
  );
}

/** The worked examples, with their points marked. */
function ArchitectureIllustrations() {
  const names: Record<string, string> = { isometric: "Isometric", "2d": "2D" };
  return <div className="arch-figs">{architecture.illustrations.map((i) => <Figure key={i.id} id={`library:${i.id}`} caption={`${i.label} (${names[i.view]}). ${i.use}`} />)}</div>;
}

/** Links to every topic, at the top of the page. */
export function ArchitectureTopics({ items }: { items: [string, string, string?][] }) {
  return <nav className="arch-topics type-body-large-regular" aria-label="On this page">{items.map(([id, label]) => <a key={id} href={`#${id}`}><span aria-hidden>↳</span> {label}</a>)}</nav>;
}

/** Architecture vocabulary: the agreed Lucide icon for each concept. */
function ArchitectureIcons() {
  return (
    <div className="icon-grid arch-icons">
      {architecture.iconSet.map((i) => (
        <div key={i.id} className="icon-tile" title={`${i.id} (Lucide: ${i.icon})`}>
          <span dangerouslySetInnerHTML={{ __html: iconSvg(i.icon, architecture.icons[i.icon], { color: iconDefaultHex, size: 24, strokeWidth: 1.5 }) }} />
          <span>{i.label}</span>
        </div>
      ))}
    </div>
  );
}
