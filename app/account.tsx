'use client';

import { createClient, type Session, type User } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './account.css';
import SplashScreen from './splash-screen';
import { DVA_CONSENT_TEXT, DVA_CONSENT_VERSION } from '../lib/paystack-enrollment';

type Mode = 'login' | 'register' | 'forgot' | 'recovery';
type WalletDatabase = {
  public: {
    Tables: {}; Views: {}; Enums: {}; CompositeTypes: {};
    Functions: { sayyeed_wallet_summary: { Args: { before_id?: string }; Returns: import('./wallet').Snapshot }; has_my_app_pin: { Args: Record<string, never>; Returns: boolean }; set_my_app_pin: { Args: { p_pin: string }; Returns: boolean }; verify_my_app_pin: { Args: { p_pin: string }; Returns: boolean } };
  };
};
let client: ReturnType<typeof createClient<WalletDatabase>> | undefined;
export function supabase() {
  client ??= createClient<WalletDatabase>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {auth:{experimental:{passkey:true}}}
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
  const label = confirm ? 'Confirm Password (6 digits)' : register ? 'Password (6 digits)' : 'Password';
  return <div className="auth-field">
    <label htmlFor={name}>{label}</label>
    <div className="auth-password"><AuthIcon name="lock"/>
      <input id={name} name={name} type={visible ? 'text' : 'password'}
        placeholder={confirm ? 'Re-enter your 6-digit password' : register ? 'Enter 6 digits' : 'Enter your password'}
        inputMode={register ? 'numeric' : 'text'} pattern={register ? '[0-9]{6}' : undefined}
        minLength={register ? 6 : 1} maxLength={register ? 6 : undefined}
        autoComplete={register ? 'new-password' : 'current-password'} required/>
      <button type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
        aria-pressed={visible} onClick={() => setVisible(!visible)}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible && <path d="M3 3l18 18"/>}</svg></button>
    </div>
  </div>;
}

export function AccountGate({ children }: { children: (user: User, signOut: () => Promise<void>) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [launchElapsed, setLaunchElapsed] = useState(false);
  const [dashboardReady, setDashboardReady] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const [mode, setMode] = useState<Mode>('login');
  const [recoveryVerified,setRecoveryVerified]=useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [problem, setProblem] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [emailValid, setEmailValid] = useState(false);
  const [fingerprintPrompt,setFingerprintPrompt]=useState(false);
  const [fingerprintBusy,setFingerprintBusy]=useState(false);
  const [fingerprintMessage,setFingerprintMessage]=useState('');
  const [neverAskFingerprint,setNeverAskFingerprint]=useState(false);
  const [appLocked,setAppLocked]=useState(false);
  const [appPinConfigured,setAppPinConfigured]=useState<boolean|null>(null);
  const [appPin,setAppPin]=useState('');
  const [appPinBusy,setAppPinBusy]=useState(false);
  const [appPinError,setAppPinError]=useState('');
  const biometricAttempted=useRef(false);


  useEffect(() => {
    const timer = window.setTimeout(() => setLaunchElapsed(true), 2600);
    const onDashboardReady = () => setDashboardReady(true);
    window.addEventListener('sayyeed:dashboard-ready', onDashboardReady);
    return () => { window.clearTimeout(timer); window.removeEventListener('sayyeed:dashboard-ready', onDashboardReady); };
  }, []);

  // Reveal the app as soon as Supabase has resolved the initial auth state.
  // Do not hold the entire WebView behind wallet/catalog readiness requests.
  useEffect(() => {
    if (!ready || !launchElapsed) return;
    setDashboardReady(true);
    window.dispatchEvent(new Event('sayyeed:dashboard-ready'));
  }, [ready, launchElapsed]);

  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('account');
    if (requested === 'register') setMode(requested);
    if (requested === 'recovery') setMode('recovery');
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.has('error_description')) setMessage('This email link has expired. Request a new one.');
    const { data } = auth().onAuthStateChange((event, current) => {
      if(event==='PASSWORD_RECOVERY' && current){setRecoveryVerified(true);setMode('recovery');}
      setSession(current);
      if(event==='SIGNED_IN')setAppLocked(false);
      if(event==='INITIAL_SESSION'&&current)setAppLocked(true);
      if(!current){setAppLocked(false);setAppPinConfigured(null);setAppPin('');}
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if(!session?.user)return;
    let active=true;
    void supabase().rpc('has_my_app_pin').then(({data,error})=>{
      if(!active)return;
      if(error){setAppPinConfigured(false);setAppPinError('Unable to check App Lock. Please refresh and try again.');return;}
      setAppPinConfigured(Boolean(data));
    });
    return()=>{active=false};
  },[session?.user.id]);

  useEffect(()=>{
    if(!session?.user||typeof document==='undefined')return;
    const lockOnReturn=()=>{if(document.visibilityState==='visible')setAppLocked(true);};
    const lockOnPageHide=()=>setAppLocked(true);
    document.addEventListener('visibilitychange',lockOnReturn);
    window.addEventListener('pagehide',lockOnPageHide);
    return()=>{document.removeEventListener('visibilitychange',lockOnReturn);window.removeEventListener('pagehide',lockOnPageHide);};
  },[session?.user.id]);

  async function unlockWithFingerprint(){
    if(fingerprintBusy)return;
    if(!Capacitor.isNativePlatform()){
      setAppPinError('Fingerprint unlock is available in the EL SAYYEED SUB Android app. Use your PIN on the website.');
      return;
    }
    setFingerprintBusy(true);setAppPinError('');
    try{
      const availability=await NativeBiometric.isAvailable();
      if(!availability.isAvailable)throw new Error('No fingerprint or supported biometric is enrolled on this device. Use your 4-digit PIN.');
      await NativeBiometric.verifyIdentity({
        title:'EL SAYYEED SUB',
        subtitle:'Secure account access',
        description:'Confirm your identity to unlock your account.',
        reason:'Unlock your EL SAYYEED SUB account',
        negativeButtonText:'Use PIN',
        maxAttempts:3,
      });
      setAppPin('');setAppLocked(false);
      if(typeof navigator.vibrate==='function')navigator.vibrate([20,35,20]);
    }catch(error){
      const detail=error instanceof Error?error.message:'Fingerprint verification was not completed.';
      if(/cancel|negative|user_canceled|authentication canceled/i.test(detail)){
        setAppPinError('Fingerprint cancelled. You can unlock with your 4-digit PIN.');
      }else{
        setAppPinError(detail+' Use your 4-digit PIN if needed.');
      }
    }finally{setFingerprintBusy(false);}
  }
  async function submitAppPin(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(appPinBusy||!/^\d{4}$/.test(appPin))return;
    setAppPinBusy(true);setAppPinError('');
    try{
      const action=appPinConfigured?'verify_my_app_pin':'set_my_app_pin';
      const {data,error}=await supabase().rpc(action,{p_pin:appPin} as never);
      if(error)throw error;
      if(appPinConfigured){if(data!==true)throw new Error('Incorrect PIN. Try again in a moment.');setAppLocked(false);}
      else{if(data!==true)throw new Error('Unable to set your App Lock PIN. Please try again.');setAppPinConfigured(true);setAppLocked(false);}
      setAppPin('');
    }catch(err){setAppPinError(err instanceof Error?err.message:'PIN verification failed.');}
    finally{setAppPinBusy(false);}
  }
  useEffect(() => {
    if(!appLocked){biometricAttempted.current=false;return;}
    if(!Capacitor.isNativePlatform()||appPinConfigured!==true||biometricAttempted.current)return;
    biometricAttempted.current=true;
    const timer=window.setTimeout(()=>{void unlockWithFingerprint();},1000);
    return()=>window.clearTimeout(timer);
  },[appLocked,appPinConfigured]);

  async function enableFingerprint(){
    if(fingerprintBusy)return;
    if(!Capacitor.isNativePlatform()){
      setFingerprintMessage('Open EL SAYYEED SUB on your Android app to enable native fingerprint unlock.');
      return;
    }
    setFingerprintBusy(true);setFingerprintMessage('');
    try{
      const availability=await NativeBiometric.isAvailable();
      if(!availability.isAvailable)throw new Error('No supported fingerprint or biometric is enrolled. Set up fingerprint in Android Settings first.');
      await NativeBiometric.verifyIdentity({
        title:'Enable EL SAYYEED SUB fingerprint',
        subtitle:'Confirm your identity',
        description:'Verify your fingerprint to enable biometric app unlock.',
        reason:'Enable fingerprint unlock for EL SAYYEED SUB',
        negativeButtonText:'Cancel',
        maxAttempts:3,
      });
      if(session?.user.id)localStorage.setItem('sy_fingerprint_prompt_never_'+session.user.id,'1');
      setFingerprintPrompt(false);
      setFingerprintMessage('');
    }catch(error){
      setFingerprintMessage(error instanceof Error?error.message:'Unable to enable fingerprint. Use your PIN for now.');
    }finally{setFingerprintBusy(false);}
  }

  function laterFingerprint(){
    if(session?.user.id)sessionStorage.setItem('sy_fingerprint_prompt_later_'+session.user.id,'1');
    setFingerprintPrompt(false);
  }

  function switchTo(next: Mode) {
    setMode(next);
    setAccepted(false);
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
      if(mode==='forgot'){
        const {error}=await auth().resetPasswordForEmail(address,{redirectTo:location.origin+'/?account=recovery'});
        if(error)throw Error('Unable to request a reset link. Try again later.');
        setMessage('If this email belongs to an account, a password reset link will be sent.');
      }else if(mode==='recovery'){
        if(!session||!recoveryVerified)throw Error('Open a fresh password reset link from your email.');
        if(password.length<6||password!==fields.get('confirm'))throw Error('Enter matching passwords of at least 6 characters.');
        const {error}=await auth().updateUser({password});if(error)throw error;
        const result=await auth().signOut({scope:'global'});if(result.error)throw result.error;
        setRecoveryVerified(false);history.replaceState(null,'',location.pathname);switchTo('login');setMessage('Password updated. Sign in with your new password.');
      }else if (mode === 'register') {
        if (!/^\d{6}$/.test(password)) throw new Error('Your password must contain exactly 6 digits.');
        if (password !== fields.get('confirm')) throw new Error('Your passwords do not match.');
        if (!/^\d{4}$/.test(String(fields.get('transactionPin') || ''))) throw new Error('Your Transaction PIN must contain exactly 4 digits.');
        if (fields.get('terms') !== 'on') throw new Error('Please accept the Terms of Service and Privacy Policy.');
        const referralCode = String(fields.get('referralCode') || '').trim();
        const paystackDvaConsent = fields.get('paystackDvaConsent') === 'on';
        const paystackDvaBank = String(fields.get('paystackDvaBank') || 'wema-bank');
        if (paystackDvaConsent && !['wema-bank', 'titan-paystack'].includes(paystackDvaBank)) throw new Error('Choose Wema Bank or Titan Bank for your deposit account.');
        const fullName = String(fields.get('name') || '').trim();
        const username = String(fields.get('username') || '').trim().toLowerCase();
        if (!fullName) throw new Error('Enter your full name.');
        if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('Username must be 3–20 characters using letters, numbers or underscores.');
        const { data, error } = await auth().signUp({ email: address, password, options: {
          emailRedirectTo: location.origin, data: { full_name: fullName, phone: '+234' + String(fields.get('phone')), username, transaction_pin: String(fields.get('transactionPin') || ''), ...(paystackDvaConsent ? { paystack_dva_consent: 'paystack_ng_dva_v1', paystack_dva_bank: paystackDvaBank } : {}), ...(referralCode ? { referral_code: referralCode } : {}) }
        } });
        if (error) throw error;
        if (!data.session) {
          setPendingEmail(address);
          setMessage('Check your email for the confirmation link. Once confirmed, sign in here.');
        }
      } else if (mode === 'login') {
        const { error } = await auth().signInWithPassword({ email: address, password });
        if (error) throw error;
        setAccepted(true);
        if (typeof navigator.vibrate === 'function') navigator.vibrate(25);
      }
    } catch (error) {
      setProblem(true);
      const detail = error instanceof Error ? error.message : 'Unable to connect. Please try again.';
      setMessage(/already registered|user already exists|email.*already|duplicate.*email/i.test(detail) ? 'This email address is already in use. Please sign in or use a different email address.' : /username.*already|registration username/i.test(detail) ? 'This username is already in use. Please choose another username.' : /phone.*already|registration phone/i.test(detail) ? 'This phone number is already in use. Please use another phone number.' : /database error saving new user|23505|duplicate key/i.test(detail) ? 'This email, phone number, or username may already be in use. Please check your details and try again.' : detail);
    } finally {
      setBusy(false);
    }
  }

  async function biometricLogin(){
    if(busy)return;
    if(!window.isSecureContext||!window.PublicKeyCredential){setProblem(true);setMessage('Open this app in Chrome or Safari over HTTPS to use a passkey.');return;}
    setBusy(true);setMessage('');setProblem(false);
    try{const {data,error}=await auth().signInWithPasskey();if(error||!data.session)throw Error('Passkey login unavailable. Sign in with your password and register a passkey in Settings.');}
    catch(error){setProblem(true);setMessage(error instanceof Error?error.message:'Passkey login failed. Use your password.');}
    finally{setBusy(false);}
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

  const showApp = ready && launchElapsed && !!session && mode!=='recovery';
  const showAuth = ready && launchElapsed && !showApp;
  const appContent = session ? <>
    {children(session.user, signOut)}
    {appLocked&&<div className="sy-app-lock-screen">
      <div className="sy-lock-topline"><span className="sy-lock-secure">SECURE ACCESS</span><span className="sy-lock-dots">•••</span></div>
      <main className="sy-lock-main">
        <h1 id="sy-app-lock-title">{appPinConfigured===false?"Set Your PIN":"Welcome Back"} <span aria-hidden="true">👋</span></h1>
        <img className="sy-lock-logo" src="/sayyeed-icon.svg" alt="EL SAYYEED SUB logo"/>
        <strong className="sy-lock-brand">EL SAYYEED SUB</strong>
        <span className="sy-lock-user">{String(session.user.user_metadata?.username||session.user.user_metadata?.full_name||session.user.email?.split("@")[0]||"Account")}</span>
        <p className="sy-lock-instruction">{appPinConfigured===false?"Create a 4-digit App Lock PIN":"Enter your 4-digit Transaction PIN"}</p>
        {appPinConfigured===true&&<button type="button" className="sy-lock-fingerprint-top" aria-label="Unlock with fingerprint" title="Unlock with fingerprint" onClick={()=>void unlockWithFingerprint()} disabled={fingerprintBusy||appPinBusy}><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 7c-13 0-23 10-23 23v5M32 15c-9 0-16 7-16 16v7M32 23c-5 0-9 4-9 9v9M32 7c13 0 23 10 23 23v3M32 15c9 0 16 7 16 16v7M32 23c5 0 9 4 9 9v12c0 8-4 13-9 13M23 41v4c0 6 3 10 9 12M16 44c0 10 5 16 12 18M48 44c0 7-2 12-6 15"/></svg><span>{fingerprintBusy?"Verifying…":"Use fingerprint"}</span></button>}
        <div className="sy-lock-indicators" aria-label={appPin.length+" of 4 digits entered"}>{[0,1,2,3].map(i=><span key={i} className={appPin.length>i?"filled":""}/>)}</div>
        <div className="sy-lock-keypad" aria-label="PIN keypad">
          {[1,2,3,4,5,6,7,8,9].map(n=><button type="button" key={n} onClick={()=>{setAppPin(v=>(v+n).slice(0,4));setAppPinError("");}} disabled={appPinBusy||appPin.length>=4}>{n}</button>)}
          <span className="sy-lock-keypad-spacer" aria-hidden="true"/>
          <button type="button" onClick={()=>setAppPin(v=>(v+"0").slice(0,4))} disabled={appPinBusy||appPin.length>=4}>0</button>
          <button type="button" className="sy-lock-delete" aria-label="Delete last digit" onClick={()=>setAppPin(v=>v.slice(0,-1))} disabled={appPinBusy||!appPin.length}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H21V20H9L2 12Z"/><path d="m12 9 6 6m0-6-6 6"/></svg></button>
        </div>
        {appPinError&&<p className="sy-lock-error" role="alert">{appPinError}</p>}
        <button type="button" className="sy-lock-submit" onClick={()=>{const form=document.getElementById("sy-lock-submit-form") as HTMLFormElement|null;form?.requestSubmit();}} disabled={appPinBusy||appPin.length!==4||appPinConfigured===null}>{appPinBusy?"Please wait…":appPinConfigured===false?"Set PIN":"Unlock account"}</button>
        <form id="sy-lock-submit-form" className="sy-lock-hidden-form" onSubmit={submitAppPin}><button type="submit" aria-hidden="true" tabIndex={-1}/></form>
        <button type="button" className="sy-lock-forgot" onClick={()=>void signOut()}>Forgot PIN?</button>
        <p className="sy-lock-logout">Have another account? <button type="button" onClick={()=>void signOut()}>Logout</button></p>
      </main>
      <footer className="sy-lock-footer"><span>◈ Secure access</span><span>⚡ Digital services</span><span>◉ Support</span></footer>
    </div>}
    {fingerprintPrompt&&<div className="sy-fingerprint-backdrop" role="presentation">
      <section className="sy-fingerprint-dialog" role="dialog" aria-modal="true" aria-labelledby="sy-fingerprint-title">
        <button type="button" className="sy-fingerprint-icon" aria-label="Enable fingerprint" disabled={fingerprintBusy} onClick={()=>void enableFingerprint()}><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"><path d="M32 7c-13 0-23 10-23 23v5M32 15c-9 0-16 7-16 16v7M32 23c-5 0-9 4-9 9v9M32 7c13 0 23 10 23 23v3M32 15c9 0 16 7 16 16v7M32 23c5 0 9 4 9 9v12c0 8-4 13-9 13M23 41v4c0 6 3 10 9 12M16 44c0 10 5 16 12 18M48 44c0 7-2 12-6 15"/></svg></button>
        <h2 id="sy-fingerprint-title">Use Fingerprint</h2>
        <p>Sign in and pay faster — without your PIN.</p>
        <button type="button" className="sy-fingerprint-enable" disabled={fingerprintBusy} onClick={()=>void enableFingerprint()}>{fingerprintBusy?'Setting up…':'Enable Fingerprint'}</button>
        {fingerprintMessage&&<p className="sy-fingerprint-error" role="status">{fingerprintMessage}</p>}
        <button type="button" className="sy-fingerprint-later" disabled={fingerprintBusy} onClick={laterFingerprint}>Maybe later</button>
        <label className="sy-fingerprint-never"><input type="checkbox" checked={neverAskFingerprint} onChange={e=>{const v=e.target.checked;setNeverAskFingerprint(v);if(v&&session?.user.id)localStorage.setItem('sy_fingerprint_prompt_never_'+session.user.id,'1');else if(session?.user.id)localStorage.removeItem('sy_fingerprint_prompt_never_'+session.user.id)}}/> Don't show this again</label>
      </section>
    </div>}
  </> : null;

const authContent = <main className={"account-screen auth-mode-"+mode}>
    <div className="auth-decor" aria-hidden="true"><svg viewBox="0 0 400 900" preserveAspectRatio="none"><defs><linearGradient id="waveRed" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff003f"/><stop offset=".5" stopColor="#a50025"/><stop offset="1" stopColor="#ff315b"/></linearGradient><linearGradient id="waveLight"><stop stopColor="#ff1647"/><stop offset=".55" stopColor="#fff0f4"/><stop offset="1" stopColor="#ff1647"/></linearGradient></defs><path d="M-30 100C100 40 110 320 265 240S420 115 460 120" fill="none" stroke="url(#waveRed)" strokeWidth="55"/><path d="M-30 80C110 35 115 295 265 220S420 90 460 100" fill="none" stroke="url(#waveLight)" strokeWidth="2"/><path d="M-30 305C115 190 180 460 430 270" fill="none" stroke="url(#waveRed)" strokeWidth="36"/><path d="M-30 290C115 175 180 445 430 255" fill="none" stroke="url(#waveLight)" strokeWidth="2"/><path d="M-20 790C120 675 200 970 430 770" fill="none" stroke="#ffb2c8" strokeWidth="65"/><path d="M-20 825C120 710 200 1000 430 805" fill="none" stroke="url(#waveRed)" strokeWidth="52"/><path d="M-20 810C120 695 200 985 430 790" fill="none" stroke="url(#waveLight)" strokeWidth="3"/></svg><i/><i/></div>
    <div className="auth-layout" key={mode}>
      <div className="auth-mast">
        <div className="auth-wordmark"><span className="auth-mark" aria-hidden="true"><img src="/sayyeed-icon.svg" alt="" width="76" height="76"/></span>
          <span>EL SAYYEED<span className="auth-subbrand">SUB</span></span>
        </div>
        <p className="auth-tagline">{mode==='login'?'Digital Services Platform · elsayyeedsub.com.ng':'Digital services and wallet'}</p>
        {mode === 'register' && <><button type="button" className="auth-back" aria-label="Back to sign in" disabled={busy} onClick={() => switchTo('login')}>←</button><h1 id="account-heading">Create your account</h1><p className="auth-intro">Join EL SAYYEED SUB in just a few steps</p></>}
      </div>
      <section className="auth-panel" aria-labelledby="account-heading">
        {(mode==="forgot"||mode==="recovery")&&<div className="auth-login-heading"><h1 id="account-heading">{mode==="forgot"?"Forgot password":"Set new password"}</h1><p>{mode==="forgot"?"Enter your registered email address.":"Use the secure link sent to your email."}</p></div>}{mode === "login" && <div className="auth-login-heading"><h1 id="account-heading">Welcome back!</h1><p>Unlock your account</p><div className="auth-biometric-preview"><button type="button" disabled={busy} onClick={biometricLogin} aria-label="Sign in with a passkey"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M15 13Q32 1 49 13M8 23Q32 3 56 23M9 37Q9 17 32 17Q55 17 55 40M15 45Q19 39 19 32Q20 24 32 24Q45 24 45 36Q45 51 35 60M9 49Q27 51 27 36Q27 31 32 31Q37 31 37 38Q37 54 24 59M15 55Q30 52 32 39M48 54Q55 45 55 38"/></svg></button><strong>Login with Fingerprint</strong><small>Fingerprint, face or device PIN · set up in Settings first</small></div><div className="auth-or"><span>or</span></div></div>}
        {!ready ? <p role="status">Opening your account…</p> :
          <form key={mode} onSubmit={submit} onInvalid={() => {if (typeof navigator.vibrate === "function") navigator.vibrate(30);}}>
            {mode === 'register' && <>
              <label className="auth-text-field"><span>Full name</span><div className="auth-input-wrap"><AuthIcon name="user"/><input name="name" placeholder="e.g. Ahmed Sayyeed" autoComplete="name" required maxLength={100}/></div></label>
              <label className="auth-text-field"><span>Phone Number</span><div className="auth-input-wrap auth-phone-wrap"><AuthIcon name="phone"/><span className="auth-country-code">+234</span><input name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="8031234567" autoComplete="off" onChange={e => { const input=e.currentTarget; const digits=input.value.replace(/\D/g, ""); const local=digits.startsWith("234") ? digits.slice(3) : digits.startsWith("0") ? digits.slice(1) : digits; input.value=local.slice(0,10); }} required/></div></label>
              <label className="auth-text-field"><span>Username</span><div className="auth-input-wrap"><AuthIcon name="user"/><input name="username" type="text" inputMode="text" pattern="[A-Za-z0-9_]{3,20}" minLength={3} maxLength={20} placeholder="e.g. ahmedsayyeed" autoComplete="username" required/></div></label>
              <label className="auth-text-field"><span>Transaction PIN (4 digits)</span><div className="auth-input-wrap"><AuthIcon name="lock"/><input name="transactionPin" type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} placeholder="Enter 4-digit PIN" autoComplete="off" required/></div></label>
              <label className="auth-text-field"><span>Referral Code (Optional)</span><div className="auth-input-wrap"><AuthIcon name="user"/><input name="referralCode" type="text" inputMode="text" maxLength={24} placeholder="Enter referral code if you have one" autoComplete="off"/></div></label>
            </>}
            {mode!=='recovery'&&<label className="auth-text-field"><span>Email address</span><div className="auth-input-wrap"><AuthIcon name="mail"/><input type="email" name="email" placeholder="you@example.com" value={email} onChange={e => {setEmail(e.target.value);setEmailValid(e.target.validity.valid);}} autoComplete="email" required/>{email && emailValid && <span className="auth-email-check" aria-label="Email format valid">✓</span>}</div></label>}

            {mode!=='forgot'&&<PasswordField register={mode==='register'||mode==='recovery'}/>}
            {(mode==='register'||mode==='recovery')&&<PasswordField register confirm/>}
            {mode==='register'&&<><label className="auth-terms"><input type="checkbox" name="terms" required/><span>I agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a> and <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>. Email verification will be required to activate my account.</span></label><label className="auth-terms"><input type="checkbox" name="paystackDvaConsent"/><span>Optional: Request a personal bank deposit account. Choose your preferred bank below. EL SAYYEED SUB may share your full name, verified email and phone number with Paystack and the selected bank to create it. You can use the app without selecting this option.</span></label><label className="auth-text-field"><span>Preferred deposit bank</span><div className="auth-input-wrap"><select name="paystackDvaBank" defaultValue="wema-bank" aria-label="Preferred deposit bank"><option value="wema-bank">Wema Bank</option><option value="titan-paystack">Titan Bank</option></select></div></label></>}{mode==='login'&&<button type="button" className="account-link" disabled={busy} onClick={()=>switchTo('forgot')}>Forgot password?</button>}
            
            <button className="auth-submit" disabled={busy || accepted || (mode==='recovery'&&!recoveryVerified)} aria-busy={busy}>{busy ? <><i className="auth-spinner" aria-hidden="true"/>Please wait…</> : accepted ? <>Signed in <span aria-hidden="true">✓</span></> : <>{mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'recovery' ? 'Update password' : 'Sign in'}<span aria-hidden="true">→</span></>}</button>
          </form>}
        {(mode==='forgot'||mode==='recovery')?<button className="account-link" type="button" disabled={busy} onClick={()=>{if(mode==='recovery'){void auth().signOut({scope:'local'}).then(({error})=>{if(error){setMessage('Unable to sign out. Try again.');return;}history.replaceState(null,'',location.pathname);setRecoveryVerified(false);switchTo('login')})}else switchTo('login')}}>Back to sign in</button>:ready && <p className="auth-footer">{mode === 'login' ? 'Don’t have an account?' : 'Have an account?'}{' '}<button type="button" disabled={busy} onClick={() => switchTo(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Sign Up' : 'Sign in'}</button></p>}
        {message && !problem && <p className="auth-message" role="status">{message}</p>}
        {message && problem && <div className="auth-alert-backdrop" role="presentation" onClick={()=>{setMessage('');setProblem(false);}}><section className="auth-alert-dialog" role="alertdialog" aria-modal="true" aria-labelledby="auth-alert-title" onClick={e=>e.stopPropagation()}><div className="auth-alert-mark" aria-hidden="true">!</div><h2 id="auth-alert-title">Unable to create account</h2><p>{message}</p><button type="button" onClick={()=>{setMessage('');setProblem(false);}}>Okay</button></section></div>}
        {pendingEmail && <button className="account-link" disabled={busy} onClick={resend}>Resend confirmation email</button>}
        {mode==='login'&&<div className="auth-login-benefits"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6zM8 12l3 3 5-6"/></svg>Secure access</span><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m13 2-10 12h8l-1 8 11-12h-8z"/></svg>Digital services</span><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 13v-2a9 9 0 0 1 18 0v2M3 13h4v7H3zM17 13h4v7h-4z"/></svg>Support</span></div>}
        <div hidden className="auth-security"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6zM8 12l3 3 5-6"/></svg><span>Secure account access</span></div>
      </section>
    </div>
  </main>;
  return <>
    <div className="sy-account-stage" style={{visibility: showApp ? (dashboardReady ? 'visible' : 'hidden') : showAuth ? 'visible' : 'hidden', opacity: showApp && dashboardReady ? 1 : showAuth ? 1 : 0, pointerEvents: showApp && dashboardReady || showAuth ? 'auto' : 'none'}}>
      {showApp ? appContent : showAuth ? authContent : null}
    </div>
    {splashVisible && <div className="sy-launch-handoff" onTransitionEnd={e => { if (e.propertyName === 'opacity' && (showAuth || (showApp && dashboardReady))) setSplashVisible(false); }} style={{opacity: showAuth || (showApp && dashboardReady) ? 0 : 1, pointerEvents: showAuth || (showApp && dashboardReady) ? 'none' : 'auto'}}><SplashScreen/></div>}
  </>;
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
