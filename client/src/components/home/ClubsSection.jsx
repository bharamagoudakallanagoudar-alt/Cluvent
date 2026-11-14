import { SAMPLE_CLUBS } from "../../mock/sampleData.js";
import { Users } from "lucide-react";

export default function ClubsSection() {
  return (
    <section id="clubs" className="py-12 scroll-mt-20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-8">
        <div>
          <span className="text-eyebrow text-accent block mb-1">Clubs</span>
          <h2 className="text-h2 text-ink">Find your people</h2>
          <p className="text-small text-muted mt-1 max-w-[60ch]">
            Technical, cultural, social. Every club runs its events here.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted bg-muted/10 border border-line px-2.5 py-0.5 rounded-full select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-muted/60 shrink-0" aria-hidden="true" />
          <span>Sample directory</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {SAMPLE_CLUBS.map((club) => (
          <div
            key={club.id}
            className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
          >
            <div>
              <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/20 text-accent font-bold text-small flex items-center justify-center mb-4">
                {club.name[0]}
              </div>
              <h3 className="text-h3 text-ink mb-1">{club.name}</h3>
              <span className="text-eyebrow text-accent block mb-2">
                {club.category}
              </span>
              <p className="text-small text-muted line-clamp-3 leading-relaxed max-w-[60ch]">{club.description}</p>
            </div>

            <div className="mt-4 pt-3 border-t border-line text-small text-muted flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-accent" />
              <span>Lead: {club.lead}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
