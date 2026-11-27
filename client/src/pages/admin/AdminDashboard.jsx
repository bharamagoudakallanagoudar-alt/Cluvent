import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { 
  ArrowLeft, 
  Calendar, 
  LogOut, 
  Users, 
  ShieldCheck, 
  Clock, 
  Building, 
  FileText,
  AlertCircle
} from "lucide-react";

export default function AdminDashboard() {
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
          <span className="text-xs text-muted">/ Institutional Administration</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs font-bold text-ink">{user?.name || "Faculty Admin"}</div>
            <div className="text-[11px] text-muted">{user?.email}</div>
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
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-line">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Faculty Administration Portal</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              Institutional Governance Console
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-2 max-w-2xl">
              Approve pending club events and leadership credentials, manage venue hall capacities, review immutable audit logs, and export institutional activity reports.
            </p>
          </div>
          <Link
            to="/admin/proctors"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-raised text-xs font-bold text-ink hover:border-accent transition-colors focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ShieldCheck className="w-4 h-4 text-accent" aria-hidden="true" />
            Manage Proctors
          </Link>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Events to Approve</div>
          <div className="text-2xl font-extrabold text-accent mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-accent" />
            <span>Awaiting faculty decision</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Club Leads to Approve</div>
          <div className="text-2xl font-extrabold text-amber-500 mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Users className="w-3 h-3 text-amber-500" />
            <span>Pending verification</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Active Venues</div>
          <div className="text-2xl font-extrabold text-ink mt-2">--</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <Building className="w-3 h-3 text-emerald-500" />
            <span>Configured halls</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-line">
          <div className="text-xs font-medium text-muted">Login & Audit Alerts</div>
          <div className="text-2xl font-extrabold text-rose-500 mt-2">0</div>
          <div className="text-[10px] text-muted mt-1 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-rose-500" />
            <span>Flagged security events</span>
          </div>
        </div>
      </div>

      {/* Main Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Events to Approve Placeholder */}
        <div className="glass-panel rounded-3xl p-6 border border-line">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent" />
              <span>Event Approval Queue</span>
            </h2>
            <span className="text-[11px] font-medium text-muted bg-line/50 px-2 py-0.5 rounded-md">
              T17 Feature
            </span>
          </div>
          <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
            <p className="text-xs font-semibold text-ink">Venue Availability & Schedule Verification</p>
            <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
              Event approval with re-verified venue conflict detection and CIE clash flags will appear here.
            </p>
          </div>
        </div>

        {/* Club Lead Approvals Placeholder */}
        <div className="glass-panel rounded-3xl p-6 border border-line">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Users className="w-4 h-4 text-accent" />
              <span>Club Leadership Requests</span>
            </h2>
            <span className="text-[11px] font-medium text-muted bg-line/50 px-2 py-0.5 rounded-md">
              T17 Feature
            </span>
          </div>
          <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
            <p className="text-xs font-semibold text-ink">Club Lead Verification</p>
            <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
              Review student applications for club coordinator roles, department affiliations, and role privileges.
            </p>
          </div>
        </div>

      </div>

      {/* Reports & Audit logs */}
      <div className="glass-panel rounded-3xl p-6 border border-line flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-ink flex items-center gap-2">
            <FileText className="w-4 h-4 text-accent" />
            <span>Institutional Activity & Compliance Reports</span>
          </h3>
          <p className="text-xs text-muted mt-1">
            Official semester activity point spreadsheets and PDF reports for autonomous university accreditation.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button disabled className="px-4 py-2 rounded-xl border border-line bg-glass text-xs font-semibold text-ink opacity-60 cursor-not-allowed">
            Semester Report (PDF)
          </button>
          <button disabled className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold opacity-60 cursor-not-allowed">
            Export Points (Excel)
          </button>
        </div>
      </div>

    </div>
  );
}
