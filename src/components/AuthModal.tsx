import React, { useState } from 'react';
import { X, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type Step = 'sign-in' | 'sign-up' | 'confirm-email' | 'forgot-password' | 'link-sent' | 'new-password';

const TITLE: Record<Step, string> = {
  'sign-in': 'Welcome Back',
  'sign-up': 'Create Deckly Account',
  'confirm-email': 'Confirm Your Email',
  'forgot-password': 'Reset Your Password',
  'link-sent': 'Check Your Email',
  'new-password': 'Choose a New Password'
};

const SUBMIT: Record<Step, string> = {
  'sign-in': 'Sign In',
  'sign-up': 'Sign Up',
  'confirm-email': 'I Confirmed, Sign In',
  'forgot-password': 'Send Link',
  'link-sent': 'Back to Sign In',
  'new-password': 'Save Password'
};

const INPUT_CLASS =
  'w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500';
const LINK_CLASS = 'text-xs text-indigo-400 hover:underline disabled:opacity-50';

export default function AuthModal({ onClose }: { onClose: () => void }) {
  const { user, linkResult, signIn, signUp, resendConfirmation, sendPasswordLink, setPassword: savePassword } = useAuth();
  const [step, setStep] = useState<Step>(linkResult === 'new-password' ? 'new-password' : 'sign-in');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(
    linkResult === 'expired' ? 'This link expired or was already used. Try to sign in, or ask for a new link.' : null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      if (step === 'confirm-email') throw new Error('This address is not confirmed yet. Open the link in the email first.');
      goTo('confirm-email');
    });
  };

  const asksEmail = step === 'sign-in' || step === 'sign-up' || step === 'forgot-password';
  const asksPassword = step === 'sign-in' || step === 'sign-up' || step === 'new-password';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative">
        <button onClick={onClose} title="Close" className="absolute top-4 right-4 text-slate-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">{TITLE[step]}</h2>
        <p className="text-xs text-slate-400 mb-6">
          {step === 'confirm-email' ? (
            <>We sent a link to <strong className="text-slate-200">{email}</strong>. Open it on any device to confirm the address, then sign in here.</>
          ) : step === 'forgot-password' ? (
            'We will email you a link to choose a new one.'
          ) : step === 'link-sent' ? (
            <>If <strong className="text-slate-200">{email}</strong> has an account, a link is on its way. Open it to choose a new password.</>
          ) : step === 'new-password' ? (
            'You will use it on all your devices.'
          ) : (
            'Sync your words across your computer and phone seamlessly.'
          )}
        </p>

        {errorMsg && (
          <div role="alert" className="mb-4 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            {errorMsg}
          </div>
        )}
        {notice && (
          <div role="status" className="mb-4 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {asksEmail && (
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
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
            </div>
          )}

          {asksPassword && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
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
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-lg text-sm transition shadow-lg shadow-indigo-600/30"
          >
            {loading ? 'Please wait...' : SUBMIT[step]}
          </button>
        </form>

        <div className="mt-4 flex flex-col items-center gap-2">
          {step === 'sign-in' && (
            <>
              <button onClick={() => goTo('sign-up')} className={LINK_CLASS}>Don't have an account? Sign Up</button>
              <button onClick={() => goTo('forgot-password')} className={LINK_CLASS}>Forgot your password?</button>
            </>
          )}
          {(step === 'sign-up' || step === 'forgot-password') && (
            <button onClick={() => goTo('sign-in')} className={LINK_CLASS}>Already have an account? Sign In</button>
          )}
          {step === 'confirm-email' && (
            <button
              disabled={loading}
              onClick={() => attempt(async () => {
                await resendConfirmation(email);
                setNotice('Sent. If it does not arrive, look in the spam folder.');
              })}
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
