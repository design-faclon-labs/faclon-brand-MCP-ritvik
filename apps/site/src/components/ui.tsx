import { useState, type ReactNode } from "react";

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return {
    copied,
    /** Copies text (unless null) and flags `key` (defaults to the text) as copied for 1.4s. */
    copy: (v: string | null, key?: string) => {
      if (v !== null) navigator.clipboard.writeText(v);
      const k = key ?? v;
      setCopied(k);
      setTimeout(() => setCopied(null), 1400);
    },
  };
}

export function CopyField({ value, label }: { value: string; label?: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="copy">
      {label && <span className="label">{label}</span>}
      <div className="copy-row">
        <code>{value}</code>
        <button className="btn" onClick={() => copy(value)}>{copied ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}

export function CodeBlock({ code }: { code: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="codeblock">
      <button className="btn btn-ghost" onClick={() => copy(code)}>{copied ? "Copied" : "Copy"}</button>
      <pre><code>{code}</code></pre>
    </div>
  );
}

export function Status({ status }: { status: string }) {
  return <span className={`status ${status}`}>{status.replace("-", " ")}</span>;
}

export function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="block">
      <h2 className="type-heading-large-medium">{title}</h2>
      {children}
    </section>
  );
}

export function Pending({ what }: { what: string }) {
  return (
    <div className="pending">
      <span className="label">Pending</span>
      <p className="type-body-medium-regular muted">No approved guidance for {what.toLowerCase()} yet. The MCP reports this as pending so agents won't guess.</p>
    </div>
  );
}

/** Collapsed-by-default extra info (use, rules) under a card. */
export function Details({ children, label = "details" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`details${open ? " open" : ""}`}>
      <button className="details-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? `Hide ${label}` : `Show ${label}`}
        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden><path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && children}
    </div>
  );
}
