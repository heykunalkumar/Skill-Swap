import { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { BrowsePage } from './components/BrowsePage';
import { MySwapsPage } from './components/MySwapsPage';
import { ProfilePage } from './components/ProfilePage';
import { AuthPage } from './components/AuthPage';

function readRouteFromHash() {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  if (hash === 'browse' || hash === 'swaps' || hash === 'profile' || hash === 'auth') {
    return hash;
  }
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState(() => readRouteFromHash());
  const [authMode, setAuthMode] = useState('signup');

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next, mode) => {
    if (mode) setAuthMode(mode);
    setRoute(next);
    window.location.hash = next;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <Navbar route={route} onNavigate={navigate} />

          <main className="flex-1">
            {route === 'home' && <HomePage onNavigate={navigate} />}
            {route === 'browse' && <BrowsePage onNavigate={navigate} />}
            {route === 'swaps' && <MySwapsPage onNavigate={navigate} />}
            {route === 'profile' && <ProfilePage onNavigate={navigate} />}
            {route === 'auth' && (
              <AuthPage
                initialMode={authMode}
                onSuccess={(next) => navigate(next)}
              />
            )}
          </main>

          <footer className="border-t border-slate-200 bg-white">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm text-slate-500">
              <div className="flex items-center gap-3">
                <span
                  className="font-bold text-slate-900"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Skill <span className="text-blue-700">Swap</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Free peer-to-peer skill exchange</span>
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <a
                  href="#home"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('home');
                  }}
                  className="hover:text-slate-900 transition-colors"
                >
                  Home
                </a>
                <a
                  href="#browse"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('browse');
                  }}
                  className="hover:text-slate-900 transition-colors"
                >
                  Browse
                </a>
                <a
                  href="#swaps"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('swaps');
                  }}
                  className="hover:text-slate-900 transition-colors"
                >
                  My Swaps
                </a>
                <a
                  href="#profile"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('profile');
                  }}
                  className="hover:text-slate-900 transition-colors"
                >
                  Profile
                </a>
              </div>
            </div>
          </footer>
        </div>
      </AuthProvider>
    </ErrorBoundary>
  );
}
