import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type Step = 'sign-in' | 'sign-up' | 'confirm-email' | 'forgot-password' | 'link-sent' | 'new-password';

const TITLE: Record<Step, string> = {
  'sign-in': 'Sign in to Deckly',
  'sign-up': 'Create an account',
  'confirm-email': 'Confirm your email',
  'forgot-password': 'Reset your password',
  'link-sent': 'Check your email',
  'new-password': 'Choose a new password',
};

const SUBMIT: Record<Step, string> = {
  'sign-in': 'Sign In',
  'sign-up': 'Sign Up',
  'confirm-email': 'I Confirmed, Sign In',
  'forgot-password': 'Send Link',
  'link-sent': 'Back to Sign In',
  'new-password': 'Save Password',
};

const INPUT_CLASS =
  'w-full h-11 px-3.5 bg-canvas border border-line rounded-xl text-base sm:text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent focus:bg-surface transition-colors';
const LINK_CLASS = 'text-xs font-medium text-accent hover:underline disabled:opacity-50';

export default function AuthModal({ onClose }: { onClose: () => void }) {
  const {
    user,
    linkResult,
    signIn,
    signUp,
    resendConfirmation,
    sendPasswordLink,
    setPassword: savePassword,
  } = useAuth();
  const [step, setStep] = useState<Step>(linkResult === 'new-password' ? 'new-password' : 'sign-in');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(
    linkResult === 'expired'
      ? 'This link expired or was already used. Try to sign in, or ask for a new link.'
      : null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const goTo = (next: Step) => {
    setStep(next);
    setErrorMsg(null);
    setNotice(null);
  };

  const attempt = async (action: () => Promise<void>) => {
    setErrorMsg(null);
    setNotice(null);
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    attempt(async () => {
      if (step === 'link-sent') return goTo('sign-in');
      if (step === 'forgot-password') {
        await sendPasswordLink(email);
        return goTo('link-sent');
      }
      if (step === 'new-password') {
        await savePassword(password);
        return onClose();
      }
      const result = await (step === 'sign-up' ? signUp : signIn)(email, password);
      if (result === 'signed-in') return onClose();
      if (step === 'confirm-email') {
        throw new Error('This address is not confirmed yet. Open the link in the email first.');
      }
      goTo('confirm-email');
    });
  };

  const asksEmail = step === 'sign-in' || step === 'sign-up' || step === 'forgot-password';
  const asksPassword = step === 'sign-in' || step === 'sign-up' || step === 'new-password';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-[390px] bg-surface border-t sm:border border-line rounded-t-2xl sm:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-sheet relative"
      >
        <button
          type="button"
          onClick={onClose}
          title="Close"
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <h2
          id="auth-modal-title"
          className="text-lg font-semibold tracking-[-0.02em] text-ink pr-8"
        >
          {TITLE[step]}
        </h2>
        <p className="text-sm text-secondary mt-1.5 mb-5 leading-relaxed">
          {step === 'confirm-email' ? (
            <>
              We sent a link to <strong className="font-medium text-ink">{email}</strong>. Open it on any device to confirm the address, then sign in here.
            </>
          ) : step === 'forgot-password' ? (
            'We will email you a link to choose a new password.'
          ) : step === 'link-sent' ? (
            <>
              If <strong className="font-medium text-ink">{email}</strong> has an account, a link is on its way. Open it to choose a new password.
            </>
          ) : step === 'new-password' ? (
            'You will use this password on all your devices.'
          ) : (
            'Keep your flashcards synced between your computer and phone.'
          )}
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 px-3.5 py-2.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs leading-relaxed"
          >
            {errorMsg}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mb-4 px-3.5 py-2.5 rounded-xl bg-learned/10 border border-learned/20 text-learned text-xs leading-relaxed"
          >
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {asksEmail && (
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-secondary mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={INPUT_CLASS}
              />
            </div>
          )}

          {asksPassword && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-secondary mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={step === 'sign-in' ? 'current-password' : 'new-password'}
                minLength={step === 'sign-in' ? undefined : 6}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 mt-1 bg-accent hover:bg-accent-hover disabled:opacity-50 text-white font-medium rounded-xl text-sm active:scale-[0.99] transition"
          >
            {loading ? 'Please wait...' : SUBMIT[step]}
          </button>
        </form>

        <div className="mt-5 flex flex-col items-center gap-2">
          {step === 'sign-in' && (
            <>
              <button type="button" onClick={() => goTo('sign-up')} className={LINK_CLASS}>
                Don't have an account? Sign Up
              </button>
              <button type="button" onClick={() => goTo('forgot-password')} className={LINK_CLASS}>
                Forgot your password?
              </button>
            </>
          )}
          {(step === 'sign-up' || step === 'forgot-password') && (
            <button type="button" onClick={() => goTo('sign-in')} className={LINK_CLASS}>
              Already have an account? Sign In
            </button>
          )}
          {step === 'confirm-email' && (
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                attempt(async () => {
                  await resendConfirmation(email);
                  setNotice('Sent. If it does not arrive, look in the spam folder.');
                })
              }
              className={LINK_CLASS}
            >
              Send it again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
