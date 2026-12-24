import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, SESSION_KEY } from '../lib/supabaseClient';
import { explainAuthError } from '../lib/authErrors';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';

export interface Account {
  id: string;
  email?: string;
}

/** 'confirm-email': the account exists, but the link in the e-mail was not opened yet. */
export type SignInResult = 'signed-in' | 'confirm-email';

/** What the link of an e-mail opened: the choice of a new password, or nothing, because it no longer works. */
export type LinkResult = 'new-password' | 'expired';

interface AuthContextType {
  /** Whose words are on this device. Offline an expired session cannot be renewed, but the words are still theirs. */
  user: Account | null;
  hasSession: boolean;
  linkResult: LinkResult | null;
  clearLinkResult: () => void;
  // These throw an Error with a message for the screen.
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signUp: (email: string, password: string) => Promise<SignInResult>;
  resendConfirmation: (email: string) => Promise<void>;
  sendPasswordLink: (email: string) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const ACCOUNT_KEY = 'deckly_account';
const readAccount = (): Account | null => JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null');

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState(readAccount);
  const [hasSession, setHasSession] = useState(false);
  const [linkResult, setLinkResult] = useState<LinkResult | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ id: session.user.id, email: session.user.email }));
      setUser(readAccount());
      setHasSession(session !== null);
      if (event === 'PASSWORD_RECOVERY') setLinkResult('new-password');
    });

    if (new URLSearchParams(window.location.hash.slice(1)).has('error')) {
      setLinkResult('expired');
      window.history.replaceState(null, '', window.location.pathname);
    }

    return () => subscription.unsubscribe();
  }, []);

  // Where the links in the e-mails return to. The final slash is necessary: the server compares this address
  // with the allowed ones (https://site/**), and sends an address that does not match to another site.
  const emailRedirectTo = `${window.location.origin}/`;

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.code === 'email_not_confirmed') return 'confirm-email';
    if (error) throw new Error(explainAuthError(error));
    return 'signed-in';
  };

  const signUp = async (email: string, password: string): Promise<SignInResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo } });
    if (error) throw new Error(explainAuthError(error));
    if (data.session) return 'signed-in';
    // For an address that already has an account the server gives no error, only a user without identities.
    if (data.user?.identities?.length === 0) throw new Error('This email already has an account. Sign in instead.');
    return 'confirm-email';
  };

  const resendConfirmation = async (email: string) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } });
    if (error) throw new Error(explainAuthError(error));
  };

  const sendPasswordLink = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: emailRedirectTo });
    if (error) throw new Error(explainAuthError(error));
  };

  const setPassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(explainAuthError(error));
  };

  const signOut = async () => {
    await syncEngine.stop();
    if (user) await wordsRepo.forgetAccount(user.id);
    localStorage.removeItem(ACCOUNT_KEY);
    setUser(null);
    // Offline there is no server to tell, and the library would keep an expired session to renew it later.
    if (!navigator.onLine) localStorage.removeItem(SESSION_KEY);
    // 'local' ends only the session of this device. The default ends the sessions of the account everywhere.
    await supabase.auth.signOut({ scope: 'local' });
    localStorage.removeItem(SESSION_KEY);
  };

  return (
    <AuthContext.Provider
      value={{
        user, hasSession, linkResult, clearLinkResult: () => setLinkResult(null),
        signIn, signUp, resendConfirmation, sendPasswordLink, setPassword, signOut
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
