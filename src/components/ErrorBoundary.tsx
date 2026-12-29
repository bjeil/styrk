import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Uventet feil i appen.'
    };
  }

  componentDidCatch(error: Error): void {
    // Logg feilen til konsoll for feilsøking
    console.error('Styrk ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-app-bg text-app-text">
        <div className="card max-w-sm w-full p-5 space-y-3 text-center">
          <h1 className="font-display text-xl text-app-text">Noe gikk galt</h1>
          <p className="text-xs text-app-muted break-words">{this.state.message}</p>
          <p className="text-xs text-app-muted">
            Eventuell pågående økt er lagret lokalt og gjenopprettes når du laster appen på nytt.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary w-full"
          >
            Last appen på nytt
          </button>
        </div>
      </div>
    );
  }
}
