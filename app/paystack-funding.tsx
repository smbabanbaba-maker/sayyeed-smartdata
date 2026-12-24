'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './account';
import { DVA_CONSENT_TEXT } from '../lib/paystack-enrollment';

type FundingState = { state: string; bank?: string; number?: string; name?: string; cached?: boolean; pilot?: boolean;
  autoRequested?: boolean; canTransfer?: boolean; creditPolicy?: 'gross'|'net'; maxKobo?: number; dailyKobo?: number };
const money = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo/100);
const statuses: Record<string,string> = {
  loading: 'Checking your account…',
  unavailable: 'Bank funding is not available for your account yet.',
  signin: 'Sign in with a verified email to continue.',
  profile: 'Add your full legal name and Nigerian phone number to your profile, then check again.',
  invalid: 'Confirm consent to create your bank account.',
  'bank-unavailable': 'Bank account assignment is temporarily unavailable. Check again.',
  pending: 'Creating your personal bank account…',
  review: 'Your account needs support review. Do not transfer money until it is confirmed.'
};

export function usePaystackFunding(userId: string) {
  const cacheKey='sayyeed:bank-account:'+userId;
  const [result, setResult] = useState<FundingState>(()=>{if(typeof window==='undefined')return {state:'loading'};try{const raw=sessionStorage.getItem(cacheKey);const saved=raw?JSON.parse(raw) as FundingState:null;return saved?.number?{...saved,state:'ready',canTransfer:true,cached:true}:{state:'loading'}}catch{return {state:'loading'}}});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const controller = useRef<AbortController|null>(null);
  const running = useRef(false);
  const autoAttempted = useRef(false);
  const polls = useRef(0);
  const load = useCallback(async (mode: 'check'|'consent' = 'check', allowAuto = true, bank?: 'wema-bank'|'titan-paystack') => {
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
      let next = await request(mode === 'consent' ? { consent: true, bank } : undefined);
      // Only the authenticated server can authorize this path. Consent was
      // affirmatively captured at registration; bank selection is automatic.
      if (allowAuto && !signal?.aborted && next.state==='missing' && next.autoRequested===true && !autoAttempted.current) {
        autoAttempted.current = true;
        setResult({state:'pending'});
        next = await request({ automatic: true });
      }
      if (!signal?.aborted) {
        if(next.state==='ready'&&next.canTransfer&&next.number){const saved={state:'ready',bank:next.bank,number:next.number,name:next.name,canTransfer:true};try{sessionStorage.setItem(cacheKey,JSON.stringify(saved))}catch{}}
        else if(next.state==='disabled'||next.state==='unavailable'||next.state==='review'){try{sessionStorage.removeItem(cacheKey)}catch{}}
        setResult(next);
      }
    } catch { if (!signal?.aborted) setResult(current=>current.cached?current:{ state: 'unavailable' }); }
    finally { if (!signal?.aborted) { running.current = false; setBusy(false); } }
  }, [userId,cacheKey]);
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
  return { result, busy, message, copy, refresh: () => { polls.current=0; autoAttempted.current=false; void load(); }, consent: (bank: 'wema-bank'|'titan-paystack') => void load('consent',false,bank) };
}
type Funding = ReturnType<typeof usePaystackFunding>;

export function HomeBankAccount({funding, openWallet}: {funding: Funding; openWallet:()=>void}) {
  const {result,message}=funding;
  if (result.state==='disabled' || result.state==='signin') return null;
  return <div className="home-bank-account" aria-live="polite">
    {result.state==='ready' && result.canTransfer && result.number ? <>
      <div><span>{result.bank}</span><strong>{result.number}</strong></div>
      <button type="button" onClick={()=>void funding.copy()} aria-label="Copy bank account number">Copy</button>
      {!!message&&<small role="status">{message}</small>}
    </> : <>
      <div><span>Personal bank account</span><small>{result.state==='missing'?'Enable wallet deposits':result.state==='ready'?'Deposits not enabled yet':statuses[result.state]||'Bank account unavailable'}</small></div>
      {result.state!=='loading'&&<button type="button" onClick={openWallet} >Check account</button>}
    </>}
  </div>;
}

export default function PaystackFunding({ funding }: { funding: Funding }) {
  const {result,busy,message}=funding;
  const [consent,setConsent]=useState(false);
  const [bank,setBank]=useState<'wema-bank'|'titan-paystack'>('wema-bank');
  if (result.state === 'disabled') return null;
  return <section id="bank-funding" className="wallet-bank-funding" aria-label="Wallet bank account">
    {result.state==='missing' ? <>
      <strong className="wallet-bank-caption">Enable bank deposits</strong>
      <label className="wallet-bank-consent">
        <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
        <span>{DVA_CONSENT_TEXT}</span>
      </label>
      <label className="wallet-bank-consent"><span>Choose bank</span><select value={bank} onChange={e=>setBank(e.target.value as 'wema-bank'|'titan-paystack')}><option value="wema-bank">Wema Bank</option><option value="titan-paystack">Titan Bank</option></select></label>
      <button className="wallet-bank-button" disabled={busy||!consent} onClick={()=>funding.consent(bank)}>{busy?'Submitting…':'Enable bank account'}</button>
    </> : result.state==='ready' && result.canTransfer && result.number ? <>
      <div className="wallet-bank-accountline">
        <div className="wallet-bank-name-and-number"><span className="wallet-bank-caption">{result.bank}</span><strong className="wallet-bank-number">{result.number}</strong></div>
        <button className="wallet-bank-button" onClick={()=>void funding.copy()} aria-label="Copy bank account number">Copy</button>
      </div>
      <small className="wallet-bank-holder">{result.name}</small>

    </> : <>
      <strong className="wallet-bank-caption">Personal bank account</strong>
      <small role="status">{result.state==='ready'?'Account created. Do not send money yet.':statuses[result.state]||'Unable to confirm your account.'}</small>
      {result.state!=='ready'&&<button className="wallet-bank-button" disabled={busy} onClick={funding.refresh}>{busy?'Checking…':'Check again'}</button>}
    </>}
    {!!message&&<small className="wallet-bank-note" role="status">{message}</small>}
  </section>;
}

export function WalletFundingHeading({ funding, onRefresh }: { funding: Funding; onRefresh:()=>void }) {
  const [open,setOpen]=useState(false);
  const {result}=funding;
  const available=result.state==='ready' && result.canTransfer;
  return <>
    <div className="sdwalletheading"><h2>Funding methods</h2>{available&&<button className="wallet-fee-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Fees &amp; limits {open?'−':'›'}</button>}</div>
    {available&&open&&<div className="wallet-fee-information">
      <p>{result.creditPolicy==='net'?'Processing fees are deducted before wallet credit.':'Your wallet receives the verified transfer amount.'}</p>
      <p>Maximum {money(result.maxKobo||0)} per transfer · {money(result.dailyKobo||0)} per day. Excess transfers require review.</p>
      {result.pilot&&<p>Operator pilot only. Do not share this account.</p>}
      <button type="button" onClick={onRefresh}>Refresh balance</button>
    </div>}
  </>;
}
