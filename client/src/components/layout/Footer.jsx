import CluventLogo from "../brand/CluventLogo.jsx";

export default function Footer() {
  return (
    <footer
      className="w-full border-t border-line mt-16 transition-colors duration-200"
      style={{ backgroundColor: "var(--card-bg)" }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6 text-small text-muted">
        
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <CluventLogo height={22} variant="symbol" />
          <div>
            <div className="font-semibold text-ink">Cluvent</div>
            <div className="text-[11px] text-muted">
              Cluvent, a student project at BMS College of Engineering.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-small">
          <a href="/#events" className="hover:text-ink transition-colors">
            Events
          </a>
          <a href="/#clubs" className="hover:text-ink transition-colors">
            Clubs
          </a>
          <a href="/#news" className="hover:text-ink transition-colors">
            News
          </a>
          <a href="/#verify" className="hover:text-ink transition-colors">
            Verify Certificate
          </a>
          <a href="/#why-cluvent" className="hover:text-ink transition-colors">
            Why Cluvent
          </a>
          <span className="text-[11px] text-muted tabular-nums">© {new Date().getFullYear()}</span>
        </div>

      </div>
    </footer>
  );
}
