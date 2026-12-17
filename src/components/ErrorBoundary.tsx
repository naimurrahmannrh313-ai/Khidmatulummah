import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--ku-bg)] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[var(--ku-card)] border border-[var(--ku-border)] rounded-xl p-8 space-y-4">
            <h1 className="text-2xl font-display font-semibold text-[var(--ku-text)]">Something needs attention</h1>
            <p className="text-sm text-[var(--ku-muted)] leading-relaxed">
              We encountered an issue loading this view. Please refresh or sign back in to continue.
            </p>
            <pre className="text-xs font-mono bg-[var(--ku-surface-alt)] border border-[var(--ku-border)] rounded-lg p-3 overflow-auto max-h-36 text-[var(--ku-text)]">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-lg text-white text-sm font-medium hover:opacity-95"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
