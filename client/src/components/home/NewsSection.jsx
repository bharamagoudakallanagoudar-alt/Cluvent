import { SAMPLE_NEWS } from "../../mock/sampleData.js";
import { MessageSquare, Calendar } from "lucide-react";

export default function NewsSection() {
  return (
    <section id="news" className="py-12 scroll-mt-20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">The News Wall</h2>
          <p className="text-xs text-muted">Direct announcements from club leads and faculty administration</p>
        </div>
        <span className="text-[11px] font-mono text-muted px-2.5 py-1 rounded-full bg-muted/10 border border-line">
          Sample news posts (T12)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {SAMPLE_NEWS.map((post) => (
          <article
            key={post.id}
            className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted mb-2 font-mono">
                <span className="font-bold text-accent">{post.club}</span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {post.date}
                </span>
              </div>
              <h3 className="font-bold text-base text-ink mb-2">{post.title}</h3>
              <p className="text-xs text-muted leading-relaxed line-clamp-3">{post.summary}</p>
            </div>

            <div className="mt-4 pt-3 border-t border-line text-[11px] text-muted flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <MessageSquare className="w-3 h-3 text-accent" />
                <span>
                  {post.commentsCount > 0 ? `${post.commentsCount} comments` : "Comments disabled"}
                </span>
              </span>
              <span className="text-accent hover:underline cursor-pointer font-medium">Read post →</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

