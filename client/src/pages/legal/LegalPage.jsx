import { Link } from "react-router-dom";
import { usePolicyVersion } from "../../hooks/usePolicyVersion.js";

export function DraftBanner() {
  return <div className="legal-draft-banner" role="status">Draft, pending review</div>;
}

export function LegalPageShell({ title, children }) {
  const policyVersion = usePolicyVersion();
  return (
    <article className="legal-page mx-auto my-8 w-full max-w-4xl px-4 sm:px-6">
      <DraftBanner />
      <header className="mt-5 border-b border-line pb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Cluvent policy{policyVersion ? ` · ${policyVersion}` : ""}</p>
        <h1 className="mt-2 text-3xl font-bold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-muted">A plain-language draft for this student project.</p>
      </header>
      <div className="legal-page-content py-6">{children}</div>
      <nav className="flex flex-wrap gap-4 border-t border-line py-5 text-sm" aria-label="Legal pages">
        <Link to="/privacy" className="text-accent underline">Privacy Policy</Link>
        <Link to="/terms" className="text-accent underline">Terms</Link>
      </nav>
    </article>
  );
}
