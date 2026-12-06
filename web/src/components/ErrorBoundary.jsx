import { Component } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

// A crash in one screen must never leave a blank page: show what happened and
// a way out. Without this, any render error unmounts the whole tree.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ui] screen crashed:', error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-50 px-5">
        <div className="card w-full max-w-lg p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[16px] font-bold text-ink-900">This screen stopped working</h1>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
                Something went wrong while drawing the page. The rest of the app is fine — reload, or go back to
                your dashboard.
              </p>
              <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-ink-50 p-2.5 font-mono text-[11px] text-ink-600 scrollbar-thin">
                {String(error?.message || error)}
              </pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-brand-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reload
                </button>
                <a
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3 py-2 text-[12.5px] font-semibold text-ink-700 hover:bg-surface-2"
                >
                  <Home className="h-3.5 w-3.5" /> Home
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
