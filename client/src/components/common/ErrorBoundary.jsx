/**
 * client/src/components/common/ErrorBoundary.jsx
 *
 * Catches render-time crashes in React subtrees.
 * Logs the error to console and displays a friendly "Something went wrong" card
 * with a "Back to dashboard" button instead of a blank page.
 */

import React from "react";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ErrorBoundary caught a render crash]:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.href = "/student";
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[50vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl p-6 sm:p-8 border border-line bg-card/90 shadow-xl text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto shadow-xs">
              <AlertCircle className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-ink">Something went wrong</h2>
              <p className="text-xs text-muted leading-relaxed">
                We encountered an unexpected error while rendering this page. You can try reloading or return to your student dashboard.
              </p>
            </div>

            {import.meta.env.DEV && this.state.error?.message && (
              <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-line/60 text-left overflow-x-auto text-[11px] text-rose-600 dark:text-rose-400 font-mono">
                {this.state.error.message}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line/80 bg-card hover:border-accent/40 text-ink text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-accent shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload</span>
              </button>

              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 transition-all focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
