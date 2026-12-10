import { SAMPLE_NEWS } from "../../mock/sampleData.js";
import { MessageSquare, Calendar, Sparkles } from "lucide-react";

export default function NewsSection() {
  const [featuredPost, ...otherPosts] = SAMPLE_NEWS;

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
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted bg-muted/10 border border-line px-2.5 py-0.5 rounded-full select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-muted/60 shrink-0" aria-hidden="true" />
          <span>Sample notices</span>
        </span>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Large Featured Card (Spans 7 columns on desktop) */}
        {featuredPost && (
          <article className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between hover:border-accent/40 hover:-translate-y-1 hover:shadow-xl transition-all duration-200 border border-line">
            <div>
              <div className="flex items-center justify-between text-small text-muted mb-4 tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-accent">{featuredPost.club}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20">
                    <Sparkles className="w-3 h-3" />
                    <span>Featured Notice</span>
                  </span>
                </div>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {featuredPost.date}
                </span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mb-3 leading-snug">
                {featuredPost.title}
              </h3>
              <p className="text-body text-muted leading-relaxed max-w-[60ch]">
                {featuredPost.summary}
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-line text-small text-muted flex items-center justify-between">
              <span className="flex items-center gap-1.5 tabular-nums">
                <MessageSquare className="w-3.5 h-3.5 text-accent" />
                <span>
                  {featuredPost.commentsCount > 0 ? `${featuredPost.commentsCount} comments` : "Comments disabled"}
                </span>
              </span>
              <span className="text-accent hover:underline cursor-pointer font-semibold text-small">Read announcement →</span>
            </div>
          </article>
        )}

        {/* Stacked Complementary Cards (Spans 5 columns on desktop) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {otherPosts.map((post) => (
            <article
              key={post.id}
              className="glass-panel rounded-3xl p-6 flex-1 flex flex-col justify-between hover:border-accent/40 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 border border-line"
            >
              <div>
                <div className="flex items-center justify-between text-small text-muted mb-3 tabular-nums">
                  <span className="font-semibold text-accent">{post.club}</span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <Calendar className="w-3 h-3" />
                    {post.date}
                  </span>
                </div>
                <h3 className="text-h3 text-ink mb-2 line-clamp-2">{post.title}</h3>
                <p className="text-small text-muted leading-relaxed line-clamp-2 max-w-[60ch]">{post.summary}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-line text-small text-muted flex items-center justify-between">
                <span className="flex items-center gap-1.5 tabular-nums text-[11px]">
                  <MessageSquare className="w-3 h-3 text-accent" />
                  <span>
                    {post.commentsCount > 0 ? `${post.commentsCount} comments` : "Comments disabled"}
                  </span>
                </span>
                <span className="text-accent hover:underline cursor-pointer font-semibold text-small">Read post →</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
