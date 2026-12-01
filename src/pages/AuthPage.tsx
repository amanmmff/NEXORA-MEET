import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/BrandMark';

type AuthMode = 'login' | 'signup' | 'reset';

export default function AuthPage() {
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialMode = (searchParams.get('mode') as AuthMode) || 'login';
  const redirectTarget = searchParams.get('redirect') || '/dashboard';

  const [mode, setMode] = useState<AuthMode>(
    initialMode === 'signup' || initialMode === 'reset' ? initialMode : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [user, navigate, redirectTarget]);

  function mapAuthError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Use Google Sign-In below or enable Email/Password.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google Sign-In popup was closed before completion.';
    }
    return err instanceof Error ? err.message : 'Authentication failed.';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        navigate(redirectTarget, { replace: true });
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password);
        setNotice('Account created and verification email sent. Redirecting to your dashboard...');
      } else {
        await resetPassword(email);
        setNotice('Password reset instructions sent to your email.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithGoogle();
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex flex-col justify-between p-6">
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-[#A7B5AC] hover:text-[#F5FFF8]">
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
        <Link to="/">
          <BrandMark />
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-10 bg-[#101B15] border border-white/10 rounded-2xl p-7 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {mode === 'login' && 'Sign in to NEXORA MEET'}
            {mode === 'signup' && 'Create your NEXORA MEET account'}
            {mode === 'reset' && 'Reset your password'}
          </h1>
          <p className="text-sm text-[#A7B5AC]">
            {mode === 'login' && 'Access your dashboard, host rooms, and meeting history.'}
            {mode === 'signup' && 'Start hosting encrypted real-time video meetings.'}
            {mode === 'reset' && 'Enter your email address to receive a password reset link.'}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#050807] rounded-lg border border-white/10">
          {(['login', 'signup', 'reset'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError('');
                setNotice('');
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors ${
                mode === m
                  ? 'bg-[#101B15] text-[#00D084] border border-[#00D084]/30'
                  : 'text-[#A7B5AC] hover:text-[#F5FFF8]'
              }`}
            >
              {m === 'login' ? 'Sign In' : m === 'signup' ? 'Sign Up' : 'Reset'}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg bg-[#050807] border border-white/15 text-sm font-medium text-[#F5FFF8] hover:border-[#00D084]/50 transition-colors min-h-[44px]"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-white/10" />
          <span className="px-3 text-xs text-[#A7B5AC]">or with email</span>
          <div className="flex-1 border-t border-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#F5FFF8] font-medium">Display Name</span>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </label>
          )}

          <label className="block space-y-1.5 text-sm">
            <span className="text-[#F5FFF8] font-medium">Email Address</span>
            <input
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
            />
          </label>

          {mode !== 'reset' && (
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#F5FFF8] font-medium">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </label>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 leading-relaxed">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-[#00D084]/10 border border-[#00D084]/30 text-xs text-[#00D084] flex items-start gap-2 leading-relaxed">
              <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] disabled:opacity-60 transition-colors min-h-[44px]"
          >
            {busy
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Link'}
          </button>
        </form>
      </div>

      <div className="text-center text-xs text-[#A7B5AC]">
        Have an invitation link? Open it directly to join as a guest without signing in.
      </div>
    </div>
  );
}
