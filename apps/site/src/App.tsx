import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { Introduction } from "./pages/Introduction";
import { OpenDiagram } from "./pages/OpenDiagram";
import { SectionPage, SubPage } from "./pages/SectionPage";

export function App() {
  const { pathname, hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
    else window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return (
    <div className={`shell${menuOpen ? " menu-open" : ""}`}>
      <Sidebar onToggleMenu={() => setMenuOpen((v) => !v)} />
      <main className="canvas">
        <Routes>
          <Route path="/" element={<Introduction />} />
          <Route path="/connect" element={<Navigate to="/ai-guidelines" replace />} />
          <Route path="/diagram" element={<OpenDiagram />} />
          <Route path="/:id" element={<SectionPage />} />
          <Route path="/:id/:sub" element={<SubPage />} />
        </Routes>
      </main>
    </div>
  );
}
