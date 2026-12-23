import { useState } from "react";
import { renderArchitecture, type ArchitectureDiagram } from "@brand/core/architecture";
import { iconSvg } from "@brand/core/icons";
import { architecture, architectureRefs, chartCtx, iconDefaultHex } from "../brand";
import { saveBlob } from "./InfographicGallery";
import { Details, useCopy } from "./ui";

/** Reference diagrams, drawn live from their sample data in either theme. */
export function ArchitectureGallery() {
  return <div className="charts">{architectureRefs.map((r) => <DiagramCard key={r.id} id={r.id} />)}</div>;
}

function DiagramCard({ id }: { id: string }) {
  const ref = architectureRefs.find((r) => r.id === id)!;
  const [theme, setTheme] = useState("light");
  const { copied, copy } = useCopy();
  const svg = renderArchitecture(architecture, { ...ref.sample, theme }, chartCtx);
  const file = () => new Blob([svg], { type: "image/svg+xml" });
  const actions: [string, string, () => void][] = [
    ["Open full size", "open", () => { const url = URL.createObjectURL(file()); window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60000); }],
    ["Download SVG", "download", () => saveBlob(file(), `${ref.id}-${theme}.svg`)],
    ["Copy SVG", "svg", () => copy(svg, "svg")],
    ["Copy data", "data", () => copy(JSON.stringify(ref.sample, null, 2), "data")],
  ];
  return (
    <article className="chartcard">
      <header className="chartcard-head">
        <div>
          <span className="label">{ref.id}</span>
          <h3 className="type-heading-small-medium">{ref.title}</h3>
        </div>
        <div className="chips">
          {Object.entries(architecture.themes).map(([k, t]) => (
            <button key={k} className={theme === k ? "on" : ""} aria-pressed={theme === k} onClick={() => setTheme(k)}>{t.label}</button>
          ))}
        </div>
      </header>
      <div className="chartcard-art">
        <div className="chart-svg arch-svg" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <Details>
        <div className="chartcard-body">
          <div><span className="label">Use it to</span><p className="type-body-medium-regular">{ref.whenToUse}</p></div>
          {ref.notFor && <div><span className="label">Not for</span><p className="type-body-medium-regular">{ref.notFor}</p></div>}
        </div>
      </Details>
      <div className="chartcard-actions">
        {actions.map(([label, key, run]) => <button key={key} onClick={run}>{copied === key ? "Copied" : label}</button>)}
      </div>
    </article>
  );
}

/** Each node, group, connector and badge, drawn by the same renderer as real diagrams. */
export function ArchitectureElements() {
  const draw = (children: ArchitectureDiagram["children"], connectors?: ArchitectureDiagram["connectors"]) =>
    renderArchitecture(architecture, { title: "Element", children, connectors }, chartCtx, { bare: true });
  const node = { id: "a", title: "Name", detail: "Short detail" };
  const rows: [string, [string, string, string][]][] = [
    ["Nodes: who owns it", Object.entries(architecture.nodes).map(([k, v]) => [v.label, v.use, draw([{ ...node, kind: k, icon: k === "actor" ? "user" : "server" }])])],
    ["Groups: real boundaries", Object.entries(architecture.groups).map(([k, v]) => [v.label, v.use, draw([{ id: "g", title: v.label, kind: k, children: [{ id: "a", title: "Element", kind: k === "system" ? "faclon" : "existing" }] }])])],
    ["Connectors: kind of flow", Object.entries(architecture.connectors).map(([k, v]) => [v.label, v.use, draw([{ id: "a", title: "From", width: 96 }, { id: "b", title: "To", width: 96 }], [{ from: "a", to: "b", type: k }])])],
    ["Status badges", Object.entries(architecture.badges).map(([k, v]) => [v.label, "Optional. One purpose per diagram, and only a status you know.", draw([{ id: "a", title: "Element", status: k }])])],
  ];
  return (
    <>
      {rows.map(([title, items]) => (
        <div key={title}>
          <h3 className="type-heading-small-medium">{title}</h3>
          <table className="table arch-elements">
            <tbody>
              {items.map(([label, use, svg]) => (
                <tr key={label}>
                  <td><div dangerouslySetInnerHTML={{ __html: svg }} /></td>
                  <td><span className="type-body-medium-semibold">{label}</span><p className="type-body-medium-regular muted">{use}</p></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

/** Architecture vocabulary: the agreed Lucide icon for each concept. */
export function ArchitectureIcons() {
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
