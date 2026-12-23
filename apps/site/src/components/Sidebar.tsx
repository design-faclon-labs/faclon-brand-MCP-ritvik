import { Link, NavLink, useLocation } from "react-router-dom";
import { brand, sectionList, mcpUrl, siteTheme } from "../brand";
import { LogoInline } from "./LogoArt";
import { useState } from "react";

const Chevron = ({ open }: { open: boolean }) => (
  <svg className={`chev${open ? " open" : ""}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden>
    <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Download = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
    <path d="M7 2v7m0 0L4 6m3 3 3-3M2.5 11.5h9" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function Logo() {
  return <LogoInline color={siteTheme.accent} height={30} />;
}

export function Sidebar({ onToggleMenu }: { onToggleMenu: () => void }) {
  const { pathname, hash } = useLocation();
  const current = pathname === "/" ? "introduction" : pathname.split("/")[1];
  const [copied, setCopied] = useState(false);

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <Link to="/" className="brandlink" aria-label={`${brand.name} home`}><Logo /></Link>
        <button className="menu-btn" onClick={onToggleMenu} aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18"><path d="M3 6h12M3 12h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        </button>
      </div>
      <nav className="nav">
        {sectionList.map((s) => {
          const active = current === s.id;
          const hasSubs = s.subsections.length > 0;
          return (
            <div key={s.id} className="nav-group">
              <NavLink to={s.id === "introduction" ? "/" : `/${s.id}`} className={`nav-item${active ? " active" : ""}`}>
                <span className="nav-title">{s.title}{s.status === "ready" && <i className="nav-done" role="img" aria-label="Complete" title="Complete" />}</span>
                {hasSubs && <Chevron open={active} />}
              </NavLink>
              {active && hasSubs && (
                <div className="subnav">
                  {s.subsections.map(([id, label, kind]) =>
                    kind === "page" ? (
                      <Link key={id} to={`/${s.id}/${id}`} className={pathname === `/${s.id}/${id}` ? "on" : ""}>{label}</Link>
                    ) : (
                      <Link key={id} to={`/${s.id}#${id}`} className={pathname === `/${s.id}` && hash === `#${id}` ? "on" : ""}>{label}</Link>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="sidebar-foot">
        <button
          className="foot-row"
          onClick={() => { navigator.clipboard.writeText(mcpUrl()); setCopied(true); setTimeout(() => setCopied(false), 1400); }}
        >
          <span>{copied ? "MCP link copied" : "Copy MCP link"}</span>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><rect x="4.5" y="4.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M9.5 2.5h-6a1 1 0 0 0-1 1v6" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        </button>
        <Link to="/exports#downloads" className="foot-row"><span>Download brand assets</span><Download /></Link>
        <Link to="/exports#pdf" className="foot-row"><span>PDF guidelines</span><Download /></Link>
      </div>
    </aside>
  );
}
