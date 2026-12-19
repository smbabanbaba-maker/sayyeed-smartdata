'use client';
import { useEffect, useState } from 'react';
import { supabase } from './account';
import NombaFunding from './nomba-funding';

type FundingState = { state: string; bank?: string; banks?: string[]; number?: string; name?: string; pilot?: boolean;
  canTransfer?: boolean; creditPolicy?: 'gross'|'net'; maxKobo?: number; dailyKobo?: number };
const money = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo/100);

export default function PaystackFunding({ onRefresh }: { onRefresh: () => void }) {
  const [result, setResult] = useState<FundingState>({ state: 'loading' });
  const [bank, setBank] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function load(create = false, signal?: AbortSignal) {
    setBusy(true); setMessage('');
    try {
      const { data } = await supabase().auth.getSession();
      if (!data.session) { setResult({ state: 'signin' }); return; }
      const response = await fetch('/api/paystack/funding', {
        method: create ? 'POST' : 'GET', signal, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
        body: create ? JSON.stringify({ bank, consent }) : undefined
      });
      const dataResult = await response.json();
      if (!signal?.aborted) setResult(dataResult);
    } catch { if (!signal?.aborted) setResult({ state: 'unavailable' }); }
    finally { if (!signal?.aborted) setBusy(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    return () => controller.abort();
  }, []);
  if (result.state === 'disabled') return <NombaFunding/>;
  const statuses: Record<string,string> = {
    loading: 'Checking your account…',
    unavailable: 'Paystack funding is not available for your account yet.',
    signin: 'Sign in with a verified email to continue.',
    profile: 'Add your full legal name and Nigerian phone number to your profile, then check again.',
    invalid: 'Select a bank and confirm consent.',
    'bank-unavailable': 'The selected bank is currently unavailable. Check again to refresh the available banks.',
    pending: 'Your account request is being processed by Paystack. Check again shortly.',
    review: 'Your account needs support review. Do not transfer money until it is confirmed.'
  };
  return <section id="bank-funding" className="sdwalletgroup">
    <h2>Personal bank account · Paystack</h2>
    {result.state === 'missing' ? <div className="panel">
      <p>Get your own dedicated NGN bank account for wallet deposits.</p>
      <label>Choose your bank
        <select value={bank} onChange={e=>setBank(e.target.value)}>
          <option value="">Select a bank</option>
          {result.banks?.includes('wema-bank')&&<option value="wema-bank">Wema Bank</option>}
          {result.banks?.includes('titan-paystack')&&<option value="titan-paystack">Paystack-Titan</option>}
        </select>
      </label>
      <label style={{display:'flex',gap:8,alignItems:'flex-start'}}>
        <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} style={{width:'auto',flexShrink:0}}/>
        <span>I agree to share my full name, verified email and phone number with Paystack and my chosen bank to create a dedicated account.</span>
      </label>
      <button className="primary" disabled={busy||!bank||!consent} onClick={()=>void load(true)}>{busy?'Submitting…':'Create my bank account'}</button>
    </div> : result.state === 'ready' ? <div className="panel">
      {result.pilot&&<p>Operator pilot only. Do not share this account.</p>}
      <p>{result.bank}</p>
      {result.canTransfer ? <>
        <strong style={{fontSize:'1.5rem',letterSpacing:1}}>{result.number}</strong>
        <p>{result.name}</p>
        <button className="outline" onClick={async()=>{try{await navigator.clipboard.writeText(result.number||'');setMessage('Account number copied.')}catch{setMessage('Select the number to copy it.')}}}>Copy account number</button>
        <p>{result.creditPolicy==='net'?'Paystack fees are deducted before wallet credit.':'Your wallet receives the verified transfer amount.'}</p>
        <p>Maximum transfer: {money(result.maxKobo||0)} · Daily limit: {money(result.dailyKobo||0)}. Transfers above limits require review.</p>
        <p>Wallet updates after Paystack confirms your transfer.</p>
        <button className="outline" onClick={onRefresh}>Refresh wallet balance</button>
      </> : <p>Account created. Transfers are not enabled yet. Do not send money.</p>}
    </div> : <>
      <p role="status">{statuses[result.state]||'Unable to confirm your account.'}</p>
      <button className="outline" disabled={busy} onClick={()=>void load()}>{busy?'Checking…':'Check again'}</button>
    </>}
    {!!message&&<p role="status">{message}</p>}
  </section>;
}
