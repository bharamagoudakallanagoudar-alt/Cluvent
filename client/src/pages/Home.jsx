import { useState, useEffect } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { SAMPLE_FALLBACK_EVENTS } from "../mock/sampleData.js";
import EventCard from "../components/home/EventCard.jsx";
import EventDetailsModal from "../components/home/EventDetailsModal.jsx";
import ClubsSection from "../components/home/ClubsSection.jsx";
import NewsSection from "../components/home/NewsSection.jsx";
import VerifySection from "../components/home/VerifySection.jsx";
import WhyCluvent from "../components/home/WhyCluvent.jsx";
import { Sparkles, Calendar } from "lucide-react";

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [events, setEvents] = useState(SAMPLE_FALLBACK_EVENTS);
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

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      
      {/* Soft Blurred Accent Light Blobs (Visible Through Real Glass) */}
      <div
        className="accent-blob bg-accent w-[34rem] h-[34rem] -top-32 -left-32"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-blue-500 w-[28rem] h-[28rem] top-1/3 -right-28"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-indigo-500 w-[30rem] h-[30rem] bottom-1/4 left-1/4"
        aria-hidden="true"
      ></div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        
        {/* Hero Section */}
        <div className="glass-panel rounded-3xl p-8 sm:p-12 mb-12 shadow-xl border border-line relative overflow-hidden">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-accent/10 border border-accent/20 text-accent">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Official BMSCE Event Platform</span>
            </div>
            
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-ink leading-tight">
              One centralized platform for campus clubs, venues & attendance.
            </h1>
            
            <p className="text-sm sm:text-base text-muted max-w-xl">
              Strict mathematical hall conflict checking, dynamic QR attendance passes, and automated Activity Point records for engineering students.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href="#events"
                className="px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-xs shadow hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
              >
                Explore Events
              </a>
              <a
                href="#why-cluvent"
                className="px-5 py-2.5 rounded-2xl border border-line bg-glass text-ink font-semibold text-xs hover:border-accent transition-colors focus-visible:outline-2 focus-visible:outline-accent"
              >
                Learn How It Works
              </a>
            </div>
          </div>
        </div>

        {/* 1. EVENTS SECTION (First in required order) */}
        <section id="events" className="py-6 scroll-mt-20">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-ink flex items-center gap-2">
                <Calendar className="w-6 h-6 text-accent" />
                <span>Upcoming Events</span>
              </h2>
              <p className="text-xs text-muted">Browse scheduled sessions across campus halls</p>
            </div>

            <div className="flex items-center gap-2">
              {isUsingLiveEvents ? (
                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                  ● Live Backend Events
                </span>
              ) : (
                <span className="text-[11px] font-mono text-muted px-2.5 py-1 rounded-full bg-muted/10 border border-line">
                  Sample events (Log in for live data)
                </span>
              )}
            </div>
          </div>

          {loadingEvents ? (
            <div className="text-center py-12 text-muted text-xs">Loading campus events...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {events.map((ev) => (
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
        <ClubsSection />

        {/* 3. NEWS SECTION */}
        <NewsSection />

        {/* 4. VERIFY CERTIFICATE SECTION */}
        <VerifySection />

        {/* 5. WHY CLUVENT SECTION */}
        <WhyCluvent />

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

