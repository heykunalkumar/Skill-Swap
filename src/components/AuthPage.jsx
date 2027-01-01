import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LIMITS } from '../types';

export function AuthPage({ initialMode, onSuccess }) {
  const { user, signUp, logIn, resetPassword } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setResetSent(false);
  }, [initialMode]);

  useEffect(() => {
    if (user) {
      onSuccess(mode === 'signup' ? 'profile' : 'browse');
    }
  }, [user, mode, onSuccess]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setResetSent(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResetSent(false);
    setSubmitting(true);

    try {
      if (mode === 'forgot') {
        const result = await resetPassword(email);
        if (!result.ok) {
          setError(result.error || 'Could not send reset email.');
          return;
        }
        setResetSent(true);
        return;
      }

      const result =
        mode === 'signup'
          ? await signUp(name, email, password)
          : await logIn(email, password);

      if (!result.ok) {
        setError(result.error || 'Could not complete sign in.');
        return;
      }

      onSuccess(mode === 'signup' ? 'profile' : 'browse');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            {mode === 'signup'
              ? 'Create your free account'
              : mode === 'forgot'
                ? 'Reset your password'
                : 'Log in to Skill Swap'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {mode === 'signup'
              ? 'Join to list your skills and start trading knowledge for free.'
              : mode === 'forgot'
                ? 'Enter your account email and we will send you a link to set a new password.'
                : 'Welcome back. Sign in to check your matches and swap requests.'}
          </p>
        </div>

        {/* Interactive mode switch */}
        {mode !== 'forgot' && (
          <div
            role="tablist"
            aria-label="Account mode"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign up
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Log in
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {resetSent && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900"
          >
            <CheckCircle2 className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              If an account exists with this email, a password reset link has been sent. Please
              check your inbox and spam folder.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-slate-800 mb-1.5">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                required
                maxLength={LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Priya Sharma"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800 mb-1.5">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              maxLength={LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline transition-colors"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center justify-center w-10 text-slate-500 hover:text-slate-800 rounded-r-lg transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
          >
            {submitting
              ? mode === 'signup'
                ? 'Creating account...'
                : mode === 'forgot'
                  ? 'Sending link...'
                  : 'Logging in...'
              : mode === 'signup'
                ? 'Join Free'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : 'Log in'}
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full py-2 px-4 text-sm font-medium text-slate-700 hover:text-blue-700 transition-colors"
            >
              Back to log in
            </button>
          )}
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span>Your email address stays private and is never shown on your profile.</span>
        </div>
      </div>
    </div>
  );
}
