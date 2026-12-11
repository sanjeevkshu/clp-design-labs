import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error) {
        readable = `Access or sync error (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
        >
          <div
            className="max-w-lg w-full p-8 border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h1 className="clp-display !text-2xl mb-3" style={{ color: 'var(--clp-ink)' }}>
              Something interrupted the exhibition
            </h1>
            <p className="clp-body !text-sm mb-6" style={{ color: 'var(--clp-muted)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium min-h-[44px] cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Reload CLP Design Labs
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
