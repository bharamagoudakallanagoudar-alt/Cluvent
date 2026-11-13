import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { 
  ArrowLeft, 
  Calendar, 
  Award, 
  QrCode, 
  LogOut, 
  CheckCircle2, 
  Sparkles, 
  Clock, 
  AlertTriangle 
} from "lucide-react";

export default function StudentDashboard() {
  const { user, logout } = useAuth();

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

      {/* Quick Stat Counter Cards (Foundation Shell) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Registered Events</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3 text-accent" />
            <span>Upcoming in semester</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Attended</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            <span>QR verified check-ins</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Activity Points</div>
          <div className="text-2xl font-extrabold text-accent mt-2">{user?.pointsTotal || 0}</div>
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

      {/* Main Bento Grid Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Upcoming Events Placeholder */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-panel rounded-3xl p-6 border border-line">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <Calendar className="w-4 h-4 text-accent" />
                <span>My Upcoming Registrations</span>
              </h2>
              <span className="text-[11px] font-medium text-muted bg-line/50 px-2 py-0.5 rounded-md">
                T13+ Feature
              </span>
            </div>

            <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
              <Calendar className="w-10 h-10 text-muted mx-auto mb-3 opacity-60" />
              <p className="text-xs font-semibold text-ink">Interactive Schedule & Ticket Vault</p>
              <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
                Full registration tickets, CIE exam timetable clash alerts, and event check-in passes will appear here once connected in upcoming tasks.
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Browse Campus Events
              </Link>
            </div>
          </div>

          {/* Skill Passport Placeholder */}
          <div className="glass-panel rounded-3xl p-6 border border-line">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent" />
                <span>Skill Passport</span>
              </h2>
              <span className="text-[11px] font-medium text-muted bg-line/50 px-2 py-0.5 rounded-md">
                T14 Feature
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-line bg-glass/20 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-ink">Technical & Coding</div>
                  <div className="text-[10px] text-muted">Web Dev, Cloud Systems, AI/ML</div>
                </div>
                <span className="text-xs font-bold text-accent">Tier 2</span>
              </div>
              <div className="p-3 rounded-xl border border-line bg-glass/20 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-ink">Leadership & Communication</div>
                  <div className="text-[10px] text-muted">Public Speaking, Event Coordination</div>
                </div>
                <span className="text-xs font-bold text-accent">Tier 1</span>
              </div>
            </div>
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
              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Ready
              </span>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-line text-center shadow-inner flex flex-col items-center justify-center">
              <div className="w-40 h-40 rounded-xl border-2 border-dashed border-line flex items-center justify-center bg-slate-50 dark:bg-slate-800/50">
                <QrCode className="w-20 h-20 text-muted opacity-40" />
              </div>
              <div className="mt-4 text-xs font-bold text-ink">Dynamic QR Ticket</div>
              <div className="text-[11px] text-muted mt-0.5">
                Scan at the venue door for instant verified attendance
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Personal QR tokens are refreshed per registration to prevent tampering and duplicate credit.
              </span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}

