import { renderInfographic } from "@brand/core/infographics";
import { assetUrl, chartCtx, infographicRefs, infographics } from "../brand";
import { Details, useCopy } from "./ui";

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Infographic reference cards: rendered in Faclon tokens, with rules and the Figma → Faclon mapping. */
export function InfographicGallery() {
  return <div className="charts">{infographicRefs.map((r) => <InfographicCard key={r.id} id={r.id} />)}</div>;
}

function InfographicCard({ id }: { id: string }) {
  const ref = infographicRefs.find((r) => r.id === id)!;
  const { copied, copy } = useCopy();
  const svg = renderInfographic(ref, null, chartCtx, { assetUrl });
  const absolute = renderInfographic(ref, null, chartCtx, { assetUrl: (f) => location.origin + assetUrl(f) });
  const category = infographics.categories.find((c) => c.id === ref.category);
  const actions: [string, () => void][] = [
    ["Copy SVG", () => copy(absolute, "svg")],
    ["Download SVG", () => saveBlob(new Blob([absolute], { type: "image/svg+xml" }), `${ref.id}.svg`)],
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
        {ref.mapping && (
          <table className="table spec">
            <tbody>
              {Object.entries(ref.mapping).map(([from, to]) => (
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
