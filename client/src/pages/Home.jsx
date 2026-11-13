import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { SAMPLE_FALLBACK_EVENTS } from "../mock/sampleData.js";
import EventCard from "../components/home/EventCard.jsx";
import EventDetailsModal from "../components/home/EventDetailsModal.jsx";
import ClubsSection from "../components/home/ClubsSection.jsx";
import NewsSection from "../components/home/NewsSection.jsx";
import VerifySection from "../components/home/VerifySection.jsx";
import WhyCluvent from "../components/home/WhyCluvent.jsx";
import { Sparkles, Calendar, ArrowRight, QrCode, Award, CheckCircle2 } from "lucide-react";

const CATEGORIES = ["All", "Technical", "Workshop", "Hackathon", "Cultural"];

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [events, setEvents] = useState(SAMPLE_FALLBACK_EVENTS);
  const [activeCategory, setActiveCategory] = useState("All");
  const [isUsingLiveEvents, setIsUsingLiveEvents] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loadingEvents, setLoadingEvents] = useState(false);

  useEffect(() => {
    async function loadEvents() {
      // Backend /api/events requires authentication
      if (!isAuthenticated) {
        setEvents(SAMPLE_FALLBACK_EVENTS);
        setIsUsingLiveEvents(false);
        return;
      }

      setLoadingEvents(true);
      try {
        const res = await api.get("/events?limit=8");
        if (res.success && Array.isArray(res.data?.events) && res.data.events.length > 0) {
          setEvents(res.data.events);
          setIsUsingLiveEvents(true);
        } else {
          setEvents(SAMPLE_FALLBACK_EVENTS);
          setIsUsingLiveEvents(false);
        }
      } catch {
        setEvents(SAMPLE_FALLBACK_EVENTS);
        setIsUsingLiveEvents(false);
      } finally {
        setLoadingEvents(false);
      }
    }

    loadEvents();
  }, [isAuthenticated]);

  const filteredEvents = events.filter((ev) => {
    if (activeCategory === "All") return true;
    return (ev.category || "").toLowerCase() === activeCategory.toLowerCase();
  });

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      
      {/* Soft Blurred Accent Light Blobs (Visible Through Real Glass) */}
      <div
        className="accent-blob bg-accent w-[34rem] h-[34rem] -top-32 -left-32"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-tint-teal w-[28rem] h-[28rem] top-1/3 -right-28"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-tint-violet w-[30rem] h-[30rem] bottom-1/4 left-1/4"
        aria-hidden="true"
      ></div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        
        {/* Hero Section */}
        <div className="hero-glass rounded-3xl p-8 sm:p-12 mb-16 relative overflow-hidden reveal-on-scroll">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-small font-semibold bg-accent/10 border border-accent/20 text-accent">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Built for BMSCE students</span>
              </div>
              
              <h1 className="text-display text-ink">
                Every campus event. <span className="text-accent-gradient">One place.</span>
              </h1>
              
              <p className="text-body text-muted max-w-[60ch]">
                Find club events at BMSCE, register in a tap, walk in with a QR ticket, and collect certificates and activity points. No more hunting through group chats.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#events"
                  className="px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-small shadow hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Explore events
                </a>
                <a
                  href="#how-it-works"
                  className="px-5 py-2.5 rounded-2xl border border-line bg-glass text-ink font-semibold text-small hover:border-accent transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                >
                  How it works
                </a>
              </div>
            </div>

            {/* Right Side: Floating Stack of Sample Glass Cards */}
            <div className="lg:col-span-5 relative mt-6 lg:mt-0 select-none">
              <div className="relative w-full max-w-md mx-auto h-[260px] sm:h-[280px]">
                
                {/* Sample Card 3 (Bottom Layer: Verifiable Certificate) */}
                <div className="absolute inset-x-0 bottom-0 glass-panel rounded-2xl p-4 border border-line shadow-md transform translate-x-4 translate-y-3 rotate-3 opacity-90 hover:opacity-100 transition-all duration-300">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-accent bg-accent/10 px-2 py-0.5 rounded-full">
                      Sample Credential
                    </span>
                    <span className="text-[10px] text-muted tabular-nums">ID: 8f4a2b9c...</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-small text-ink truncate">Certificate of Participation</div>
                      <div className="text-[11px] text-muted">BMSCE • 40 Activity Points</div>
                    </div>
                  </div>
                </div>

                {/* Sample Card 2 (Middle Layer: QR Door Pass) */}
                <div className="absolute inset-x-0 top-10 glass-panel rounded-2xl p-4 border border-line shadow-xl transform -translate-x-3 -rotate-2 hover:rotate-0 transition-all duration-300 bg-card/90">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      Sample Ticket
                    </span>
                    <span className="text-[10px] text-muted flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      <span>Ready to scan</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center p-2 shrink-0 shadow-inner">
                      <QrCode className="w-7 h-7 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-small text-ink truncate">Hack Night 2026</div>
                      <div className="text-[11px] text-muted tabular-nums">Seat 42 • Door Check-in</div>
                    </div>
                  </div>
                </div>

                {/* Sample Card 1 (Top Layer: Featured Snapshot) */}
                <div className="absolute inset-x-0 top-0 glass-panel rounded-2xl p-4 border border-line shadow-2xl bg-card/95 hover:-translate-y-1 transition-all duration-300">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted bg-muted/10 px-2 py-0.5 rounded-full">
                      Sample Preview
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                      Protocol Club
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-small text-ink truncate">Hack Night 2026</div>
                      <div className="text-[11px] text-muted truncate">Dr. D.S. Narayan Memorial Hall</div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex flex-col items-center justify-center text-center tabular-nums shrink-0">
                      <span className="text-[9px] font-bold text-accent uppercase leading-none">NOV</span>
                      <span className="text-xs font-extrabold text-ink leading-tight">14</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>

        {/* 1. EVENTS SECTION */}
        <section id="events" className="py-6 scroll-mt-20 reveal-on-scroll">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
            <div>
              <span className="text-eyebrow text-accent block mb-1">Upcoming</span>
              <h2 className="text-h2 text-ink flex items-center gap-2">
                <Calendar className="w-7 h-7 text-accent" />
                <span>What&apos;s happening on campus</span>
              </h2>
              <p className="text-small text-muted mt-1 max-w-[60ch]">
                Pick an event, check the venue and seats, and register.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isUsingLiveEvents ? (
                <span className="text-small text-emerald-600 dark:text-emerald-400 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 font-medium">
                  ● Live Backend Events
                </span>
              ) : (
                <span className="text-small text-muted px-3 py-1 rounded-full bg-muted/10 border border-line font-medium">
                  Sample events (Log in for live data)
                </span>
              )}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-small font-medium transition-all focus-visible:outline-2 focus-visible:outline-accent shrink-0 ${
                  activeCategory === cat
                    ? "bg-accent text-white shadow-sm"
                    : "bg-card border border-line text-muted hover:text-ink hover:border-accent/40"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {loadingEvents ? (
            <div className="text-center py-12 text-muted text-small">Loading campus events...</div>
          ) : filteredEvents.length === 0 ? (
            <div className="text-center py-12 text-muted text-small bg-card rounded-3xl border border-line p-8">
              No events found in category &ldquo;{activeCategory}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredEvents.map((ev) => (
                <EventCard
                  key={ev._id || ev.id}
                  event={ev}
                  onViewDetails={(e) => setSelectedEvent(e)}
                />
              ))}
            </div>
          )}
        </section>

        {/* 2. CLUBS SECTION */}
        <div className="reveal-on-scroll">
          <ClubsSection />
        </div>

        {/* 3. NEWS SECTION */}
        <div className="reveal-on-scroll">
          <NewsSection />
        </div>

        {/* 4. VERIFY CERTIFICATE SECTION */}
        <div className="reveal-on-scroll">
          <VerifySection />
        </div>

        {/* 5. WHY CLUVENT SECTION */}
        <div className="reveal-on-scroll">
          <WhyCluvent />
        </div>

        {/* CTA Band */}
        <div className="hero-glass rounded-3xl p-8 sm:p-12 my-12 text-center relative overflow-hidden reveal-on-scroll">
          <div className="max-w-xl mx-auto space-y-4">
            <h2 className="text-h2 text-ink">Ready to join the next event?</h2>
            <p className="text-body text-muted max-w-[60ch] mx-auto">
              Sign in to save seats, download passes, and track all your club activities in one verified trail.
            </p>
            <div className="pt-2">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-accent text-white font-semibold text-small shadow hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span>Sign up with your college email</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <EventDetailsModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}

    </div>
  );
}
