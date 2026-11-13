import { ShieldCheck, CalendarCheck, QrCode, Award } from "lucide-react";

export default function WhyCluvent() {
  const pillars = [
    {
      icon: CalendarCheck,
      title: "Strict Venue Conflict Engine",
      description:
        "Mathematical interval overlap detection blocks double-booked halls at the database layer before any event reaches faculty approval.",
    },
    {
      icon: ShieldCheck,
      title: "Faculty Administration & Audit",
      description:
        "Every event proposal and club leadership change undergoes faculty review with immutable, timestamped audit logging.",
    },
    {
      icon: QrCode,
      title: "Idempotent QR Attendance",
      description:
        "One-time dynamic signed QR tokens prevent proxy check-ins and duplicate activity point awards.",
    },
    {
      icon: Award,
      title: "Automated Skill Passport",
      description:
        "Verified check-ins credit AICTE/VTU Activity Points into ledgers and produce cryptographically verifiable PDF certificates.",
    },
  ];

  return (
    <section id="why-cluvent" className="py-12 scroll-mt-20">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Why Cluvent</h2>
        <p className="text-xs text-muted">Architected specifically for BMS College of Engineering campus operations</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {pillars.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.title}
              className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
            >
              <div>
                <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-ink mb-2">{p.title}</h3>
                <p className="text-xs text-muted leading-relaxed">{p.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

