import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RESQTRIX runtime error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#FAF9F7] p-6 text-[#292522]">
          <div className="w-full max-w-md rounded-xl border border-[#E5E4E2] bg-white p-6 text-center shadow-sm">
            <h1 className="font-display text-xl font-bold text-[#8B6F5C]">RESQTRIX Recovery Mode</h1>
            <p className="mt-2 text-sm text-[#77716C]">
              A display error interrupted the interface. You can reload to restore the command center.
            </p>
            {this.state.message && (
              <p className="mt-3 rounded-lg border border-[#D69A42]/40 bg-[#FDF7EC] px-3 py-2 font-mono text-xs text-[#292522]">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rq-btn-primary mt-5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              Reload Command Center
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>,
  );
}
