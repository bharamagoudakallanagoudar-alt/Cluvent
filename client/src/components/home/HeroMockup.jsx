import { Calendar, CheckCircle2, QrCode, Award } from "lucide-react";

const MINI_CALENDAR_DAYS = [
  { day: "14", active: false, dot: "var(--cat-tech-dot)" },
  { day: "15", active: false, dot: null },
  { day: "16", active: false, dot: "var(--cat-workshop-dot)" },
  { day: "17", active: false, dot: null },
  { day: "18", active: true, dot: "var(--cat-hackathon-dot)" },
  { day: "19", active: false, dot: "var(--cat-cultural-dot)" },
  { day: "20", active: false, dot: null },
];

export default function HeroMockup() {
  return (
    <div className="w-full max-w-md mx-auto space-y-3" aria-label="Product workflow preview">
      {/* Top Preview Card: IST Calendar + Featured Slot */}
      <div className="cv-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full cv-tint-muted">
            Sample preview
          </span>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full cv-tint-accent inline-flex items-center gap-1 tabular-nums">
            <Calendar className="w-3 h-3" aria-hidden="true" />
            <span>DEC · IST</span>
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-3" aria-hidden="true">
          {MINI_CALENDAR_DAYS.map((cell) => (
            <div
              key={cell.day}
              className={`rounded-xl py-2 flex flex-col items-center justify-center gap-1 tabular-nums border ${
                cell.active ? "cv-tint-accent font-bold" : "cv-surface-panel text-muted"
              }`}
            >
              <span className="text-xs leading-none">{cell.day}</span>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: cell.dot || "transparent" }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink truncate">Hack Night 2026</div>
            <div className="text-xs text-muted truncate">Dr. B.S. Narayan Memorial Hall</div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-xl cv-tint-violet shrink-0 tabular-nums">
            18 Dec · 18:00
          </span>
        </div>
      </div>

      {/* Bottom Split Cards: Door QR Ticket & Activity Points Ring */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="cv-card rounded-2xl p-4 flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl cv-tint-teal flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-ink truncate">Gate QR Ticket</div>
            <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5 tabular-nums">
              <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: "var(--tint-teal)" }} aria-hidden="true" />
              <span className="truncate">Seat #42 verified</span>
            </div>
          </div>
        </div>

        <div className="cv-card rounded-2xl p-4 flex items-center gap-3 min-w-0">
          <div className="relative w-11 h-11 shrink-0 flex items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--line)"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="88"
                strokeDashoffset="22"
              />
            </svg>
            <Award className="w-4 h-4 text-accent absolute" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-ink truncate tabular-nums">+40 Points</div>
            <div className="text-[11px] text-muted truncate">Skill Passport synced</div>
          </div>
        </div>
      </div>
    </div>
  );
}
