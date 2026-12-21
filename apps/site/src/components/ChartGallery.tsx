import { useState } from "react";
import { renderChart } from "@brand/core/charts";
import { chartCtx, chartRefs, chartRoles, dataviz } from "../brand";
import { Details, useCopy } from "./ui";

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Colour roles every chart uses, resolved from the palette. */
export function ChartRoles() {
  return (
    <div className="roles">
      {chartRoles.map((r) => (
        <div key={r.role} className="role">
          <div className="role-chip" style={{ background: r.hex }} />
          <div className="role-info">
            <span className="type-body-medium-medium">{r.label}</span>
            <span className="mono muted">{r.hex}</span>
            <span className="type-body-small-regular muted">{r.use}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChartGallery() {
  const [cat, setCat] = useState<string>("all");
  const counts = Object.fromEntries(dataviz.categories.map((c) => [c.id, chartRefs.filter((r) => r.category === c.id).length]));
  const shown = chartRefs.filter((r) => cat === "all" || r.category === cat);
  return (
    <div className="gallery">
      <div className="chips">
        <button className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>All <span>{chartRefs.length}</span></button>
        {dataviz.categories.map((c) => (
          <button key={c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)} title={c.question}>
            {c.title} <span>{counts[c.id]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && (
        <div className="pending">
          <span className="label">No references yet</span>
          <p className="type-body-small-regular muted">{dataviz.categories.find((c) => c.id === cat)?.question} Charts for this category will appear here once added.</p>
        </div>
      )}
      {shown.map((r) => <ChartCard key={r.id} id={r.id} />)}
    </div>
  );
}

function ChartCard({ id }: { id: string }) {
  const ref = chartRefs.find((r) => r.id === id)!;
  const { copied, copy } = useCopy();
  const svg = renderChart(ref, null, chartCtx);
  const category = dataviz.categories.find((c) => c.id === ref.category);
  const actions: [string, () => void][] = [
    ["Copy SVG", () => copy(svg, "svg")],
    ["Download SVG", () => save(new Blob([svg], { type: "image/svg+xml" }), `${ref.id}.svg`)],
    ["Copy data", () => copy(JSON.stringify(ref.sample, null, 2), "data")],
    ["Copy spec", () => copy(JSON.stringify(ref, null, 2), "spec")],
  ];
  return (
    <article className="chartcard">
      <header className="chartcard-head">
        <div>
          <span className="label">{category?.title} · {ref.id}</span>
          <h3 className="type-heading-small-medium">{ref.title}</h3>
        </div>
      </header>
      <div className="chartcard-art">
        <div className="chart-svg" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <Details>
      <div className="chartcard-body">
        <div>
          <span className="label">Use it to</span>
          <p className="type-body-medium-regular">{ref.whenToUse}</p>
          {ref.notFor && (<><span className="label">Not for</span><p className="type-body-medium-regular">{ref.notFor}</p></>)}
        </div>
        <div>
          <span className="label">Rules</span>
          <ul className="rules small">{ref.rules.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      {(ref as { mapping?: Record<string, string> }).mapping && (
        <table className="table spec">
          <tbody>
            {Object.entries((ref as { mapping?: Record<string, string> }).mapping!).map(([from, to]) => (
              <tr key={from}><td><span className="mono">{from}</span></td><td className="muted">→ {to}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      </Details>
      <div className="chartcard-actions">
        {actions.map(([label, run]) => {
          const k = label.split(" ")[1]?.toLowerCase();
          return <button key={label} onClick={run}>{copied === k ? "Copied" : label}</button>;
        })}
      </div>
    </article>
  );
}
