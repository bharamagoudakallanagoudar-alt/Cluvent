import { SAMPLE_CLUBS } from "../../mock/sampleData.js";
import { Users } from "lucide-react";

export default function ClubsSection() {
  return (
    <section id="clubs" className="py-12 scroll-mt-20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Clubs on Cluvent</h2>
          <p className="text-xs text-muted">Technical, cultural, and leadership student societies at BMSCE</p>
        </div>
        <span className="text-[11px] font-mono text-muted px-2.5 py-1 rounded-full bg-muted/10 border border-line">
          Sample directory (T12)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {SAMPLE_CLUBS.map((club) => (
          <div
            key={club.id}
            className="glass-panel rounded-3xl p-5 flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
          >
            <div>
              <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/20 text-accent font-bold text-sm flex items-center justify-center mb-3">
                {club.name[0]}
              </div>
              <h3 className="font-bold text-sm text-ink mb-1">{club.name}</h3>
              <span className="text-[10px] uppercase font-semibold text-accent block mb-2">
                {club.category}
              </span>
              <p className="text-xs text-muted line-clamp-3">{club.description}</p>
            </div>

            <div className="mt-4 pt-3 border-t border-line text-[11px] text-muted flex items-center gap-1.5 font-mono">
              <Users className="w-3 h-3 text-accent" />
              <span>Lead: {club.lead}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

