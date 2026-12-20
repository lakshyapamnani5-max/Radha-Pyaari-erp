import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while loading the application.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application render error:', error);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F6EF] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E2DAC6] rounded-xl p-6 shadow-sm text-center space-y-4">
            <h1 className="font-serif-heading text-xl font-semibold text-[#172E47]">
              Unable to load preview
            </h1>
            <p className="text-sm text-[#5C6B7C] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded-lg transition-colors"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
