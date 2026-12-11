'use client';

import { createClient, type Session, type User } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import './account.css';

type Mode = 'login' | 'register';
type WalletDatabase = {
  public: {
    Tables: {}; Views: {}; Enums: {}; CompositeTypes: {};
    Functions: { sayyeed_wallet_summary: { Args: { before_id?: string }; Returns: import('./wallet').Snapshot } };
  };
};
let client: ReturnType<typeof createClient<WalletDatabase>> | undefined;
export function supabase() {
  client ??= createClient<WalletDatabase>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!
  );
  return client;
}

function auth() {
  return supabase().auth;
}

function AuthIcon({name}: {name: 'user' | 'phone' | 'mail' | 'lock'}) {
  const paths = {user:'M20 21v-2a7 7 0 0 0-14 0v2 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8',phone:'M7 3H4a1 1 0 0 0-1 1c0 9 8 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 3c-4-2-6-4-8-8l3-2z',mail:'M3 5h18v14H3z M3 6l9 7 9-7',lock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2'};
  return <svg className="auth-icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function PasswordField({ confirm = false, register }: { confirm?: boolean; register: boolean }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? 'confirm' : 'password';
  const label = confirm ? 'Confirm password' : 'Password';
  return <div className="auth-field">
    <label htmlFor={name}>{label}</label>
    <div className="auth-password"><AuthIcon name="lock"/>
      <input id={name} name={name} type={visible ? 'text' : 'password'}
        placeholder={confirm ? 'Re-enter your password' : register ? 'At least 8 characters' : 'Enter your password'}
        minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} required/>
      <button type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
        aria-pressed={visible} onClick={() => setVisible(!visible)}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible && <path d="M3 3l18 18"/>}</svg></button>
    </div>
  </div>;
}

export function AccountGate({ children }: { children: (user: User, signOut: () => Promise<void>) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('account');
    if (requested === 'register') setMode(requested);
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.has('error_description')) setMessage('This email link has expired. Request a new one.');
    const { data } = auth().onAuthStateChange((_event, current) => {
      setSession(current);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  function switchTo(next: Mode) {
    setMode(next);
    setMessage('');
    setProblem(false);
    setPendingEmail('');
  }

  async function signOut() {
    const { error } = await auth().signOut({ scope: 'local' });
    if (error) throw error;
    switchTo('login');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password') || '');
    const address = email.trim();
    setBusy(true);
    setMessage('');
    setProblem(false);
    try {
      if (mode === 'register') {
        if (password !== fields.get('confirm')) throw new Error('Your passwords do not match.');
        const fullName = String(fields.get('name') || '').trim();
        if (!fullName) throw new Error('Enter your full name.');
        const { data, error } = await auth().signUp({ email: address, password, options: {
          emailRedirectTo: location.origin, data: { full_name: fullName, phone: String(fields.get('phone')) }
        } });
        if (error) throw error;
        if (!data.session) {
          setPendingEmail(address);
          setMessage('Check your email for the confirmation link. Once confirmed, sign in here.');
        }
      } else if (mode === 'login') {
        const { error } = await auth().signInWithPassword({ email: address, password });
        if (error) throw error;
      }
    } catch (error) {
      setProblem(true);
      setMessage(error instanceof Error ? error.message : 'Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    try {
      const { error } = await auth().resend({ type: 'signup', email: pendingEmail, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      setProblem(false);
      setMessage('Confirmation email requested. Please check your inbox.');
    } catch (error) {
      setProblem(true);
      setMessage(error instanceof Error ? error.message : 'Please try again.');
    } finally { setBusy(false); }
  }

  if (ready && session) return children(session.user, signOut);
  const title = { login: 'Sign in', register: 'Create account' }[mode];
  return <main className={"account-screen auth-mode-"+mode}>
    <div className="auth-layout">
      <div className="auth-mast">
        <div className="auth-wordmark"><span className="auth-mark" aria-hidden="true"><svg viewBox="0 0 64 64" width="58" height="58" fill="currentColor"><path d="M24 3h38L49 16H29l-8 8h25l10 12-27 25H0l14-13h18l9-9H15L4 27Z"/></svg></span>
          <span>Sayyeed<span className="auth-subbrand">SmartData</span></span>
        </div>
        <h1 id="account-heading">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="auth-intro">{mode === 'login' ? 'Sign in to your Sayyeed account' : 'Join Sayyeed SmartData in just a few steps'}</p>
      </div>
      <section className="auth-panel" aria-labelledby="account-heading">
        {!ready ? <p role="status">Opening your account…</p> :
          <form key={mode} onSubmit={submit}>
            {mode === 'register' && <>
              <label className="auth-text-field"><span>Full name</span><div className="auth-input-wrap"><AuthIcon name="user"/><input name="name" placeholder="e.g. Ahmed Sayyeed" autoComplete="name" required maxLength={100}/></div></label>
              <label className="auth-text-field"><span>Phone number</span><div className="auth-input-wrap"><AuthIcon name="phone"/><input name="phone" type="tel" inputMode="tel" pattern="0[0-9]{10}" maxLength={11} placeholder="e.g. 08031234567" autoComplete="tel-national" required/></div></label>
            </>}
            <label className="auth-text-field"><span>Email address</span><div className="auth-input-wrap"><AuthIcon name="mail"/><input type="email" name="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required/></div></label>
            <PasswordField register={mode === 'register'}/>
            {mode === 'register' && <PasswordField register confirm/>}
            <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : title}<span aria-hidden="true">→</span></button>
          </form>}
        {ready && <p className="auth-footer">{mode === 'login' ? 'New to Sayyeed?' : 'Have an account?'}{' '}<button type="button" disabled={busy} onClick={() => switchTo(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create account' : 'Sign in'}</button></p>}
        {message && <p className="auth-message" role={problem ? 'alert' : 'status'}>{message}</p>}
        {pendingEmail && <button className="account-link" disabled={busy} onClick={resend}>Resend confirmation email</button>}
      </section>
    </div>
  </main>;
}

export function AccountDetails({ user, security, back }: { user: User, security: boolean, back: () => void }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      {
        const name = String(fields.get('name')).trim();
        if (!name) throw new Error('Enter your full name.');
        const { error } = await auth().updateUser({ data: { full_name: name, phone: String(fields.get('phone')) } });
        if (error) throw error;
        setMessage('Profile saved.');
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <section className="account-card"><h2>{security ? 'Account security' : 'Personal information'}</h2>
    <p>{user.email}</p>{security ? <p>Email verification: {user.email_confirmed_at ? "Confirmed" : "Pending"}</p> : <form onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" defaultValue={user.user_metadata.full_name || ''} required maxLength={100}/></label>
      <label>Phone number<input name="phone" type="tel" pattern="0[0-9]{10}" maxLength={11} defaultValue={user.user_metadata.phone || ''} required/></label>
      <button disabled={busy}>Save changes</button>
    </form>}<p role="status">{message}</p><button className="account-link" onClick={back}>Back to profile</button></section>;
}
