import { Link } from "react-router-dom";
import { brand, sectionList } from "../brand";
import { Halftone } from "../components/Halftone";
import { Status } from "../components/ui";

export function Introduction() {
  const intro = sectionList[0];
  return (
    <>
      <section className="intro-hero">
        <div className="intro-copy">
          <h1 className="type-display-small-medium">{brand.name} Brand Guidelines</h1>
          <p className="type-body-medium-regular muted lead">{intro.summary}</p>
        </div>
        <Halftone className="halftone" />
      </section>
      <section className="index">
        {sectionList.slice(1).map((s, i) => (
          <Link key={s.id} to={`/${s.id}`} className="index-row">
            <span className="mono muted">{String(i + 1).padStart(2, "0")}</span>
            <span className="type-heading-small-medium">{s.title}</span>
            <span className="type-body-medium-regular muted">{s.summary}</span>
            <Status status={s.status} />
          </Link>
        ))}
      </section>
    </>
  );
}
