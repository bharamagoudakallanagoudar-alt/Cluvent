import { Building2, QrCode, Award, Compass, Search, TicketCheck, FileCheck } from "lucide-react";

export default function WhyCluvent() {
  const steps = [
    {
      num: "01",
      icon: Search,
      title: "Find an event",
      description: "Browse scheduled club activities across halls and departments.",
    },
    {
      num: "02",
      icon: TicketCheck,
      title: "Register and get your QR",
      description: "Reserve your seat in one tap and receive your personal ticket.",
    },
    {
      num: "03",
      icon: FileCheck,
      title: "Attend and collect your certificate",
      description: "Check in at the door to earn your verified credential and points.",
    },
  ];

  const pillars = [
    {
      icon: Building2,
      title: "Venue overlap check",
      description: "Every event is checked against venue availability before it is approved.",
    },
    {
      icon: QrCode,
      title: "One registration & atomic seats",
      description: "Your ticket shows the event and your name; organisers scan it at the door.",
    },
    {
      icon: Award,
      title: "Proctor-verified points",
      description: "Every certificate has a public verification ID.",
    },
    {
      icon: Compass,
      title: "Your activity trail",
      description: "See the events you joined and volunteered at in one place.",
    },
  ];

  return (
    <div className="space-y-16 py-12">
      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20">
        <div className="mb-8">
          <span className="text-eyebrow text-accent block mb-1">How it works</span>
          <h2 className="text-h2 text-ink">Three steps to campus events</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.title}
                className="glass-panel rounded-3xl p-6 relative flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-small font-bold text-muted/60 tabular-nums">{s.num}</span>
                  </div>
                  <h3 className="text-h3 text-ink mb-2">{s.title}</h3>
                  <p className="text-small text-muted leading-relaxed max-w-[60ch]">{s.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Why Cluvent */}
      <section id="why-cluvent" className="scroll-mt-20">
        <div className="mb-8">
          <span className="text-eyebrow text-accent block mb-1">Why Cluvent</span>
          <h2 className="text-h2 text-ink">Built to be fair under load</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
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
                  <h3 className="text-h3 text-ink mb-2">{p.title}</h3>
                  <p className="text-small text-muted leading-relaxed max-w-[60ch]">{p.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
