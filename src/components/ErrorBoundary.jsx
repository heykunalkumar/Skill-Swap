import React from 'react';
import { AlertCircle } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  state = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error) {
    let readable = 'Something unexpected happened. Please refresh the page.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        readable = parsed.error.includes('Quota exceeded')
          ? 'Daily database quota exceeded. Please try again tomorrow.'
          : 'A database error occurred. Please check your permissions and try again.';
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <AlertCircle className="w-8 h-8 text-blue-700 mx-auto mb-4" aria-hidden="true" />
            <h1 className="text-xl font-bold text-slate-900 mb-2">Something went wrong</h1>
            <p className="text-sm text-slate-600 mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
