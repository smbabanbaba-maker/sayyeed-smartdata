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
  return <main className="account-screen"><section className="account-card">
    <span className="account-brand">SAYYEED SMARTDATA</span><h1>{title}</h1>
    {!ready ? <p role="status">Opening your account…</p> : <>
      <form key={mode} onSubmit={submit}>
        {mode === 'register' && <><label>Full name<input name="name" autoComplete="name" required maxLength={100}/></label>
          <label>Phone number<input name="phone" type="tel" inputMode="tel" pattern="0[0-9]{10}" maxLength={11} placeholder="08012345678" autoComplete="tel-national" required/></label></>}
        <label>Email address<input type="email" name="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required/></label>
        <label>Password<input name="password" type="password" minLength={mode === 'login' ? 1 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required/></label>
        {mode === 'register' && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" required/></label>}
        <button disabled={busy}>{busy ? 'Please wait…' : title}</button>
      </form>
      {message && <p role={problem ? 'alert' : 'status'}>{message}</p>}
      {pendingEmail && <button className="account-link" disabled={busy} onClick={resend}>Resend confirmation email</button>}
      <div className="account-links">{mode === 'login' ? <><button disabled={busy} onClick={() => switchTo('register')}>Create account</button></> :
        <button disabled={busy} onClick={() => switchTo('login')}>Back to sign in</button>}</div>
    </>}
  </section></main>;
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
