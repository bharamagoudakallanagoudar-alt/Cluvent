import CluventLogo from "../brand/CluventLogo.jsx";

export default function Footer() {
  return (
    <footer className="w-full border-t border-line glass-panel mt-16 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6 text-xs text-muted">
        
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <CluventLogo height={22} variant="symbol" />
          <div>
            <div className="font-semibold text-ink">BMSCE Cluvent</div>
            <div className="text-[11px]">Centralized College Event Platform • Bengaluru 560019</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
          <a href="/#verify" className="hover:text-ink transition-colors">
            Verify Certificate
          </a>
          <a href="/#why-cluvent" className="hover:text-ink transition-colors">
            Why Cluvent
          </a>
          <a href="/admin/login" className="hover:text-ink transition-colors opacity-70 hover:opacity-100">
            Admin Portal
          </a>
          <span className="text-[11px] text-muted">© {new Date().getFullYear()} BMSCE</span>
        </div>

      </div>
    </footer>
  );
}

