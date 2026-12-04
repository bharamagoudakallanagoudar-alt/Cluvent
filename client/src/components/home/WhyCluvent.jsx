import {
  Building2,
  ShieldCheck,
  Award,
  Search,
  TicketCheck,
  FileCheck,
} from "lucide-react";

const STEPS = [
  {
    num: "01",
    icon: Search,
    tint: "cv-tint-accent",
    title: "Find an event",
    description: "Browse approved club events with exact hall names, IST timings, and live seat counts.",
  },
  {
    num: "02",
    icon: TicketCheck,
    tint: "cv-tint-violet",
    title: "Register and get your QR",
    description: "Claim your seat in one tap and carry your personal door pass QR into the venue.",
  },
  {
    num: "03",
    icon: FileCheck,
    tint: "cv-tint-teal",
    title: "Attend and collect your certificate",
    description: "Check in at the gate to trigger your verifiable certificate, skills, and points.",
  },
];

const TRUST_PILLARS = [
  {
    icon: Building2,
    tint: "cv-tint-accent",
    title: "Venue overlap check",
    description:
      "Every submission and admin approval re-checks hall schedules so overlapping bookings cannot slip through.",
  },
  {
    icon: ShieldCheck,
    tint: "cv-tint-violet",
    title: "One registration & atomic seats",
    description:
      "Each student holds at most one active registration per event while an atomic seat update prevents overselling.",
  },
  {
    icon: Award,
    tint: "cv-tint-teal",
    title: "Proctor-verified points",
    description:
      "Activity points and skill trails are audited by faculty Proctors alongside public 32-character certificate IDs.",
  },
];

export default function WhyCluvent() {
  return (
    <div className="space-y-16 py-12">
      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20">
        <div className="mb-8">
          <span className="text-eyebrow text-accent block mb-1">How it works</span>
          <h2 className="text-h2 text-ink">Three steps to campus events</h2>
        </div>

        <div className="relative">
          <div
            className="hidden md:block absolute top-11 left-12 right-12 h-0.5 cv-steps-rail pointer-events-none"
            aria-hidden="true"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
            {STEPS.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.title}
                  className="cv-card cv-card-interactive rounded-3xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center ${s.tint}`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full cv-tint-muted tabular-nums">
                        {s.num}
                      </span>
                    </div>
                    <h3 className="text-h3 text-ink mb-2">{s.title}</h3>
                    <p className="text-small text-muted leading-relaxed max-w-[60ch]">
                      {s.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Trust Band */}
      <section id="why-cluvent" className="scroll-mt-20">
        <div className="mb-8">
          <span className="text-eyebrow text-accent block mb-1">Trust &amp; Fairness</span>
          <h2 className="text-h2 text-ink">Built to be fair under load</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TRUST_PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="cv-card cv-card-interactive rounded-3xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-4 ${p.tint}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-h3 text-ink mb-2">{p.title}</h3>
                  <p className="text-small text-muted leading-relaxed max-w-[60ch]">
                    {p.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
