import CluventLogo from "../brand/CluventLogo.jsx";

export default function Footer() {
  return (
    <footer className="cluvent-footer w-full mt-16 border-t border-line transition-colors duration-200">
      <div className="cluvent-footer-accent" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-9 pb-5">
        <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] items-start gap-8 pb-8">
          <div className="flex items-start gap-4">
            <span className="mt-1 shrink-0"><CluventLogo height={24} variant="symbol" /></span>
            <div>
              <div className="font-bold text-ink text-base tracking-tight">Cluvent</div>
              <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-muted">
                One campus space for discovering events, connecting with clubs, and celebrating student achievements.
              </p>
              <span className="cluvent-footer-tag mt-3 inline-flex">Built for BMSCE campus life</span>
            </div>
          </div>

          <nav aria-label="Footer navigation" className="sm:justify-self-end">
            <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Explore Cluvent</div>
            <div className="flex flex-wrap gap-x-5 gap-y-3 text-[12px] font-medium text-muted">
              <a href="/#events" className="hover:text-accent transition-colors">Events</a>
              <a href="/#clubs" className="hover:text-accent transition-colors">Clubs</a>
              <a href="/#news" className="hover:text-accent transition-colors">Campus news</a>
              <a href="/#verify" className="hover:text-accent transition-colors">Verify certificate</a>
              <a href="/#why-cluvent" className="hover:text-accent transition-colors">About the project</a>
              <a href="/privacy" className="hover:text-accent transition-colors">Privacy Policy</a>
              <a href="/terms" className="hover:text-accent transition-colors">Terms</a>
            </div>
          </nav>
        </div>

        <div className="cluvent-footer-bottom flex flex-col sm:flex-row items-center justify-between gap-2 pt-4 text-[10px] text-muted">
          <span>© {new Date().getFullYear()} Cluvent · BMS College of Engineering student project</span>
          <span>Campus events, all in one place.</span>
        </div>
      </div>
    </footer>
  );
}
