import { useState, useEffect } from "react";
import { CheckCircle2, Server, ShieldCheck, Laptop } from "lucide-react";

export default function App() {
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch("http://localhost:5000/api/health")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setHealthData(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 py-4 px-6 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              Cluvent
            </span>
            <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2.5 py-0.5 rounded-full">
              BMSCE Event Hub
            </span>
          </div>
          <span className="text-sm text-slate-500 font-mono">Phase 0: T0.1 Setup Complete</span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 flex-1 w-full">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight sm:text-4xl">
            Welcome to Cluvent
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-2xl mx-auto">
            Centralized college event management platform for BMSCE with custom calendar, strict venue conflict checking, QR attendance, and automated activity points.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center mb-4">
              <Laptop className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-slate-800 mb-1">Vite + React Client</h3>
            <p className="text-xs text-slate-500">Tailwind CSS configured and verified.</p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center mb-4">
              <Server className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-slate-800 mb-1">Express API Server</h3>
            <p className="text-xs text-slate-500">Modular REST architecture running on Node.js.</p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-slate-800 mb-1">Auth Stub Ready</h3>
            <p className="text-xs text-slate-500">Contract: req.user = {"{ id, role, clubId }"}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              Backend Health Status
            </h2>
            <span className="text-xs font-mono text-slate-400">GET /api/health</span>
          </div>

          {loading && (
            <p className="text-sm text-slate-500 animate-pulse">Connecting to server at http://localhost:5000/api/health...</p>
          )}

          {error && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              <p className="font-semibold">Server not reachable yet</p>
              <p className="text-xs mt-1">Start the server using: <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">cd server && npm run dev</code></p>
            </div>
          )}

          {healthData && (
            <div className="bg-slate-900 text-emerald-400 p-4 rounded-lg font-mono text-xs overflow-x-auto">
              <pre>{JSON.stringify(healthData, null, 2)}</pre>
            </div>
          )}
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        Cluvent · Built for BMSCE · Task T0.1 Complete
      </footer>
    </div>
  );
}

