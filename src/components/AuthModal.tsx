import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEnterDemo: () => void;
  initialMode?: 'login' | 'register';
}

export function AuthModal({
  isOpen,
  onClose,
  onEnterDemo,
  initialMode = 'login',
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [showConsoleGuide, setShowConsoleGuide] = useState(false);

  if (!isOpen) return null;

  async function handleGoogleSignIn() {
    setError(null);
    setInfoMessage(null);
    setShowConsoleGuide(false);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in window was closed before completing.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setShowConsoleGuide(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password || password.length < 6) {
      setError('Enter a valid email address and a password of at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const displayName = name.trim();
        if (displayName.length < 2) {
          setError('Please enter your full name (at least 2 characters).');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName });
        await sendEmailVerification(cred.user);
        setInfoMessage(
          'Account created. Check your inbox to verify your email address before submitting reports, or sign in instantly with Google.'
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (cred.user.emailVerified) {
          onClose();
        } else {
          setInfoMessage(
            'Your email address is not verified yet. Please verify via the link sent to your inbox, or continue with Google Sign-In.'
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('operation-not-allowed') ||
        msg.includes('configuration-not-found')
      ) {
        setShowConsoleGuide(true);
        setError(
          'Email/Password sign-in is not yet enabled in this Firebase project. Use Google Sign-In below or enable Email/Password in the Firebase Console.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setError('Incorrect email or password.');
      } else if (msg.includes('email-already-in-use')) {
        setError('An account already exists with this email. Switch to Sign In.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to FindIt AI' : 'Create your FindIt AI account'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Submit verified lost or found reports, receive match alerts, and manage claims.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
        >
          <span className="w-5 h-5 rounded bg-white text-blue-700 font-bold text-xs flex items-center justify-center">
            G
          </span>
          Continue with Google
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 px-3 text-xs text-slate-500">or use email</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <div className="flex p-1 bg-slate-100 rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                maxLength={80}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@organization.org"
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              minLength={6}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
              <span>{infoMessage}</span>
            </div>
          )}

          {showConsoleGuide && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-700 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-blue-900">
                <Info className="w-4 h-4 text-blue-700" aria-hidden="true" />
                Enable Email/Password in Firebase Console
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-slate-700">
                <li>Open Firebase Console &rarr; Authentication &rarr; Sign-in method.</li>
                <li>Click Add new provider &rarr; Email/Password and enable it.</li>
                <li>Save changes and retry email registration or sign-in.</li>
              </ol>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
          >
            {loading
              ? 'Processing...'
              : mode === 'login'
                ? 'Sign In with Email'
                : 'Create Account'}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Want to explore without signing in?</span>
          <button
            type="button"
            onClick={() => {
              onEnterDemo();
              onClose();
            }}
            className="font-semibold text-blue-700 hover:text-blue-800 underline underline-offset-2"
          >
            Open Demonstration Mode
          </button>
        </div>
      </div>
    </div>
  );
}
