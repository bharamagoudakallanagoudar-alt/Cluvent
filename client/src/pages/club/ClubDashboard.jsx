import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { 
  ArrowLeft, 
  Calendar, 
  QrCode, 
  LogOut, 
  CheckCircle2, 
  Users, 
  Plus, 
  Sparkles, 
  Clock, 
  ShieldCheck,
  Search
} from "lucide-react";

export default function ClubDashboard() {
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
          <span className="text-xs text-muted">/ Club Leadership Portal</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs font-bold text-ink">{user?.name || "Club Lead"}</div>
            <div className="text-[11px] text-muted">
              {user?.clubId ? `Lead ID: ${user.clubId.substring(0, 8)}...` : user?.email}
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

      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-line flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Verified Club Leadership</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Club Command Center
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-2 max-w-xl">
            Schedule hall venues with automated conflict checking, manage event registrations, launch QR check-ins, and publish updates.
          </p>
        </div>

        <button 
          disabled
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-accent text-white font-bold text-xs opacity-60 cursor-not-allowed shadow-md shrink-0"
          title="Create event form connects in upcoming event management tasks"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Event (T13)</span>
        </button>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Semester Events</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-accent" />
            <span>Across campus venues</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Total Registrations</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Users className="w-3 h-3 text-emerald-500" />
            <span>Atomic seat allocation</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Attendance Rate</div>
          <div className="text-2xl font-extrabold text-accent mt-2">--%</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-accent" />
            <span>Verified QR scans</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Awaiting Approval</div>
          <div className="text-2xl font-extrabold text-amber-500 mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-500" />
            <span>Admin hall review</span>
          </div>
        </div>
      </div>

      {/* Main Grid: My Events + Scanner & Slot Finder */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Events Table Preview */}
        <div className="lg:col-span-2 glass-panel rounded-3xl p-6 border border-line">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent" />
              <span>Organized Events</span>
            </h2>
            <span className="text-[11px] font-medium text-muted bg-line/50 px-2 py-0.5 rounded-md">
              T13+ Feature
            </span>
          </div>

          <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
            <Sparkles className="w-10 h-10 text-muted mx-auto mb-3 opacity-60" />
            <p className="text-xs font-semibold text-ink">Club Event Pipeline</p>
            <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
              Full event management (drafting, strict venue conflict validation, attendee list download, and cancellation workflows) will connect in subsequent tasks.
            </p>
          </div>
        </div>

        {/* Right Column: Live Check-in & Smart Slot Finder */}
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 border border-line">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <QrCode className="w-4 h-4 text-accent" />
                <span>Live Check-in Scanner</span>
              </h2>
              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20">
                P1 Spec
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-line text-center shadow-inner">
              <QrCode className="w-12 h-12 text-accent mx-auto mb-2 opacity-80" />
              <div className="text-xs font-bold text-ink">Idempotent Door Scanner</div>
              <p className="text-[11px] text-muted mt-1">
                Scans student tickets with instant duplicate prevention and offline resilience.
              </p>
              <button
                disabled
                className="mt-4 w-full py-2.5 rounded-xl border border-line bg-glass text-xs font-bold text-ink opacity-60 cursor-not-allowed"
              >
                Open Camera Scanner (T15)
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6 border border-line">
            <h2 className="text-base font-bold text-ink flex items-center gap-2 mb-3">
              <Search className="w-4 h-4 text-accent" />
              <span>Smart Slot Finder</span>
            </h2>
            <p className="text-xs text-muted mb-4">
              Find unoccupied hall slots without manual spreadsheet checks.
            </p>
            <div className="p-3 rounded-xl border border-line bg-glass/40 text-xs text-muted text-center">
              Available in Event Management (T13)
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
