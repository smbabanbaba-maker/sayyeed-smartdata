'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './account';
import { DVA_CONSENT_TEXT } from '../lib/paystack-enrollment';
import NombaFunding from './nomba-funding';

type FundingState = { state: string; bank?: string; number?: string; name?: string; pilot?: boolean;
  autoRequested?: boolean; canTransfer?: boolean; creditPolicy?: 'gross'|'net'; maxKobo?: number; dailyKobo?: number };
const money = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo/100);
const statuses: Record<string,string> = {
  loading: 'Checking your account…',
  unavailable: 'Paystack funding is not available for your account yet.',
  signin: 'Sign in with a verified email to continue.',
  profile: 'Add your full legal name and Nigerian phone number to your profile, then check again.',
  invalid: 'Confirm consent to create your bank account.',
  'bank-unavailable': 'Bank account assignment is temporarily unavailable. Check again.',
  pending: 'Creating your personal bank account…',
  review: 'Your account needs support review. Do not transfer money until it is confirmed.'
};

export function usePaystackFunding(userId: string) {
  const [result, setResult] = useState<FundingState>({ state: 'loading' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const controller = useRef<AbortController|null>(null);
  const running = useRef(false);
  const autoAttempted = useRef(false);
  const polls = useRef(0);
  const load = useCallback(async (mode: 'check'|'consent' = 'check', allowAuto = true) => {
    if (running.current) return;
    running.current = true;
    const signal = controller.current?.signal;
    setBusy(true); setMessage('');
    try {
      const { data } = await supabase().auth.getSession();
      if (signal?.aborted) return;
      if (!data.session || data.session.user.id !== userId) { setResult({ state: 'signin' }); return; }
      const request = async (body?: object): Promise<FundingState> => {
        const response = await fetch('/api/paystack/funding', {
          method: body ? 'POST' : 'GET', signal, cache: 'no-store',
          headers: { Authorization: 'Bearer ' + data.session!.access_token, 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined
        });
        return response.json();
      };
      let next = await request(mode === 'consent' ? { consent: true } : undefined);
      // Only the authenticated server can authorize this path. Consent was
      // affirmatively captured at registration; bank selection is automatic.
      if (allowAuto && !signal?.aborted && next.state==='missing' && next.autoRequested===true && !autoAttempted.current) {
        autoAttempted.current = true;
        setResult({state:'pending'});
        next = await request({ automatic: true });
      }
      if (!signal?.aborted) setResult(next);
    } catch { if (!signal?.aborted) setResult({ state: 'unavailable' }); }
    finally { if (!signal?.aborted) { running.current = false; setBusy(false); } }
  }, [userId]);
  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort; running.current = false; autoAttempted.current = false; polls.current = 0;
    setResult({state:'loading'}); void load();
    return () => abort.abort();
  }, [load]);
  useEffect(() => {
    if (busy || result.state!=='pending' || polls.current>=12) return;
    const timer = window.setTimeout(() => { polls.current++; void load('check',false); }, 5000);
    return () => window.clearTimeout(timer);
  }, [busy,result,load]);
  async function copy() {
    if (!result.canTransfer || !result.number) return;
    try { await navigator.clipboard.writeText(result.number); setMessage('Account number copied.'); }
    catch { setMessage('Select the account number to copy it.'); }
  }
  return { result, busy, message, copy, refresh: () => { polls.current=0; autoAttempted.current=false; void load(); }, consent: () => void load('consent',false) };
}
type Funding = ReturnType<typeof usePaystackFunding>;

export function HomeBankAccount({funding, openWallet}: {funding: Funding; openWallet:()=>void}) {
  const {result,message}=funding;
  if (result.state==='disabled' || result.state==='signin') return null;
  return <div className="home-bank-account" aria-live="polite">
    {result.state==='ready' && result.canTransfer && result.number ? <>
      <div><span>{result.bank} · Wallet deposits</span><strong>{result.number}</strong></div>
      <button type="button" onClick={()=>void funding.copy()} aria-label="Copy bank account number">Copy</button>
      {!!message&&<small role="status">{message}</small>}
    </> : <>
      <div><span>Personal bank account</span><small>{result.state==='missing'?'Enable wallet deposits':result.state==='ready'?'Deposits not enabled yet':statuses[result.state]||'Bank account unavailable'}</small></div>
      {result.state!=='loading'&&<button type="button" onClick={openWallet}>Details</button>}
    </>}
  </div>;
}

export default function PaystackFunding({ funding, onRefresh }: { funding: Funding; onRefresh: () => void }) {
  const {result,busy,message}=funding;
  const [consent,setConsent]=useState(false);
  if (result.state === 'disabled') return <NombaFunding/>;
  return <section id="bank-funding" className="sdwalletgroup">
    <h2>Personal bank account · Paystack</h2>
    {result.state === 'missing' ? <div className="panel">
      <p>Your bank is assigned automatically when a provider is available.</p>
      <label style={{display:'flex',gap:8,alignItems:'flex-start'}}>
        <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} style={{width:'auto',flexShrink:0}}/>
        <span>{DVA_CONSENT_TEXT}</span>
      </label>
      <button className="primary" disabled={busy||!consent} onClick={funding.consent}>{busy?'Submitting…':'Enable my bank account'}</button>
    </div> : result.state === 'ready' ? <div className="panel">
      {result.pilot&&<p>Operator pilot only. Do not share this account.</p>}
      <p>{result.bank}</p>
      {result.canTransfer ? <>
        <strong style={{fontSize:'1.5rem',letterSpacing:1}}>{result.number}</strong>
        <p>{result.name}</p>
        <button className="outline" onClick={()=>void funding.copy()}>Copy account number</button>
        <p>{result.creditPolicy==='net'?'Paystack fees are deducted before wallet credit.':'Your wallet receives the verified transfer amount.'}</p>
        <p>Maximum transfer: {money(result.maxKobo||0)} · Daily limit: {money(result.dailyKobo||0)}. Transfers above limits require review.</p>
        <p>Wallet updates after Paystack confirms your transfer.</p>
        <button className="outline" onClick={onRefresh}>Refresh wallet balance</button>
      </> : <p>Account created. Transfers are not enabled yet. Do not send money.</p>}
    </div> : <>
      <p role="status">{statuses[result.state]||'Unable to confirm your account.'}</p>
      <button className="outline" disabled={busy} onClick={funding.refresh}>{busy?'Checking…':'Check again'}</button>
    </>}
    {!!message&&<p role="status">{message}</p>}
  </section>;
}
