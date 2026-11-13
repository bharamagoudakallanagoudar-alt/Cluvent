import { SAMPLE_NEWS } from "../../mock/sampleData.js";
import { MessageSquare, Calendar } from "lucide-react";

export default function NewsSection() {
  return (
    <section id="news" className="py-12 scroll-mt-20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-8">
        <div>
          <span className="text-eyebrow text-accent block mb-1">News</span>
          <h2 className="text-h2 text-ink">Fresh from the clubs</h2>
          <p className="text-small text-muted mt-1 max-w-[60ch]">
            Announcements, results and notices posted by clubs and faculty.
          </p>
        </div>
        <span className="text-small text-muted px-3 py-1 rounded-full bg-muted/10 border border-line">
          Sample notices
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {SAMPLE_NEWS.map((post) => (
          <article
            key={post.id}
            className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:border-accent/40 transition-all duration-200"
          >
            <div>
              <div className="flex items-center justify-between text-small text-muted mb-3 tabular-nums">
                <span className="font-semibold text-accent">{post.club}</span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {post.date}
                </span>
              </div>
              <h3 className="text-h3 text-ink mb-2">{post.title}</h3>
              <p className="text-small text-muted leading-relaxed line-clamp-3 max-w-[60ch]">{post.summary}</p>
            </div>

            <div className="mt-5 pt-3 border-t border-line text-small text-muted flex items-center justify-between">
              <span className="flex items-center gap-1.5 tabular-nums">
                <MessageSquare className="w-3.5 h-3.5 text-accent" />
                <span>
                  {post.commentsCount > 0 ? `${post.commentsCount} comments` : "Comments disabled"}
                </span>
              </span>
              <span className="text-accent hover:underline cursor-pointer font-semibold text-small">Read post →</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
