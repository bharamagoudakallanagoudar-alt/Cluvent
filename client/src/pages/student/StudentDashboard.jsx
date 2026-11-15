import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useMyRegistrations } from "../../hooks/useMyRegistrations.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import TicketModal from "../../components/student/TicketModal.jsx";
import { 
  ArrowLeft, 
  Calendar, 
  Award, 
  QrCode, 
  LogOut, 
  CheckCircle2, 
  Sparkles, 
  Clock, 
  AlertTriangle,
  MapPin,
  Loader2
} from "lucide-react";

export default function StudentDashboard() {
  const { user, logout } = useAuth();
  const { registrations, loading } = useMyRegistrations();
  const [activeTab, setActiveTab] = useState("upcoming");
  const [ticketEvent, setTicketEvent] = useState(null);

  // Separate upcoming vs past registrations
  const { upcoming, past, attendedCount } = useMemo(() => {
    const up = [];
    const p = [];
    let attended = 0;
    const now = new Date();

    for (const r of registrations) {
      if (r.attended) {
        attended++;
      }
      const eventEnd = r.eventId?.endTime ? new Date(r.eventId.endTime) : (r.eventId?.startTime ? new Date(r.eventId.startTime) : null);
      const isEnded = eventEnd && eventEnd < now;

      if (r.status === "cancelled" || isEnded || r.attended) {
        p.push(r);
      } else {
        up.push(r);
      }
    }

    return { upcoming: up, past: p, attendedCount: attended };
  }, [registrations]);

  const activeList = activeTab === "upcoming" ? upcoming : past;
  const primaryUpcoming = upcoming.length > 0 ? upcoming[0] : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Top Navigation & Profile Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-line bg-glass text-xs font-semibold text-ink hover:text-accent transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <span className="text-xs text-muted">/ Student Dashboard</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs font-bold text-ink">{user?.name || "Student"}</div>
            <div className="text-[11px] text-muted">
              {user?.branch ? `${user.branch} • Year ${user.year}` : user?.email}
            </div>
          </div>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/20 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Welcome Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-line relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/20 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Student Portal</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Welcome back, {user?.name?.split(" ")[0] || "Scholar"}
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-2 leading-relaxed">
            Track your verified registrations, live check-in QR tickets, earned activity points, and skill credentials across all BMSCE campus clubs.
          </p>
        </div>
        <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-8 opacity-10 pointer-events-none hidden md:block">
          <Award className="w-64 h-64 text-accent" />
        </div>
      </div>

      {/* Quick Stat Counter Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Registered Events</div>
          <div className="text-2xl font-extrabold text-ink mt-2">
            {loading ? "--" : upcoming.length}
          </div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3 text-accent" />
            <span>Upcoming in semester</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Attended</div>
          <div className="text-2xl font-extrabold text-ink mt-2">
            {loading ? "--" : attendedCount}
          </div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            <span>QR verified check-ins</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Activity Points</div>
          <div className="text-2xl font-extrabold text-accent mt-2">
            {user?.pointsTotal ?? "--"}
          </div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Award className="w-3 h-3 text-accent" />
            <span>Institutional points total</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Certificates Issued</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <QrCode className="w-3 h-3 text-indigo-400" />
            <span>Tamper-proof verifiable</span>
          </div>
        </div>
      </div>

      {/* Main Grid: My Registrations (2 cols) & Active Pass (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: My Registrations */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-panel rounded-3xl p-6 border border-line">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <Calendar className="w-4 h-4 text-accent" />
                <span>My Registrations</span>
              </h2>

              {/* Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-line/40 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab("upcoming")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    activeTab === "upcoming"
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Upcoming ({upcoming.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("past")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    activeTab === "past"
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Past ({past.length})
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-accent" />
                <span className="text-xs text-muted">Loading registrations...</span>
              </div>
            ) : activeList.length === 0 ? (
              <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
                <Calendar className="w-10 h-10 text-muted mx-auto mb-3 opacity-60" />
                <p className="text-xs font-semibold text-ink">
                  {activeTab === "upcoming" ? "No upcoming registrations" : "No past registrations"}
                </p>
                <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
                  {activeTab === "upcoming"
                    ? "Browse through club events across the campus and secure your seat."
                    : "Events you attend or cancel will appear here in your history."}
                </p>
                {activeTab === "upcoming" && (
                  <Link
                    to="/"
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Browse Campus Events
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {activeList.map((reg) => {
                  const ev = reg.eventId;
                  if (!ev) return null;
                  const schedule = formatEventSchedule(ev);
                  const venueName = ev.venueId?.name || "Campus Venue";

                  return (
                    <div
                      key={reg._id}
                      className="p-4 rounded-2xl border border-line bg-card/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-accent/30 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold text-accent">
                            {ev.clubId?.name || "BMSCE Club"}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              reg.attended
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : reg.status === "cancelled"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                : "bg-accent/10 text-accent border-accent/20"
                            }`}
                          >
                            {reg.attended ? "Checked In" : reg.status}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-ink leading-tight truncate">
                          {ev.title}
                        </h3>
                        <div className="flex items-center gap-3 text-[11px] text-muted tabular-nums pt-0.5">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-accent shrink-0" />
                            <span>{schedule.primary} · {schedule.secondary}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-accent shrink-0" />
                            <span className="truncate max-w-[14ch]">{venueName}</span>
                          </span>
                        </div>
                      </div>

                      {reg.status !== "cancelled" && (
                        <button
                          type="button"
                          onClick={() => setTicketEvent(ev)}
                          className="shrink-0 px-3.5 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>View ticket</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Check-in QR Ticket Card */}
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 border border-line">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <QrCode className="w-4 h-4 text-accent" />
                <span>Active Check-in Pass</span>
              </h2>
              {primaryUpcoming && (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Ready
                </span>
              )}
            </div>

            {primaryUpcoming ? (
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-line text-center shadow-inner flex flex-col items-center justify-center">
                <div className="w-full text-left mb-3">
                  <div className="text-[10px] font-bold text-accent uppercase tracking-wide">
                    Next upcoming
                  </div>
                  <div className="text-xs font-bold text-ink truncate mt-0.5">
                    {primaryUpcoming.eventId?.title}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setTicketEvent(primaryUpcoming.eventId)}
                  className="w-full py-2.5 rounded-xl bg-accent text-white font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent shadow"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Show Pass &amp; QR</span>
                </button>
                <div className="text-[11px] text-muted mt-2">
                  Scan at the venue door for instant verified attendance
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-line text-center shadow-inner flex flex-col items-center justify-center">
                <div className="w-40 h-40 rounded-xl border-2 border-dashed border-line flex items-center justify-center bg-slate-50 dark:bg-slate-800/50">
                  <QrCode className="w-20 h-20 text-muted opacity-40" />
                </div>
                <div className="mt-4 text-xs font-bold text-ink">No Active Passes</div>
                <div className="text-[11px] text-muted mt-0.5">
                  Register for an upcoming event to get a check-in ticket
                </div>
              </div>
            )}

            <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Personal QR tokens are unique per registration to prevent tampering and duplicate credit.
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* Ticket Modal */}
      {ticketEvent && (
        <TicketModal event={ticketEvent} onClose={() => setTicketEvent(null)} />
      )}

    </div>
  );
}
