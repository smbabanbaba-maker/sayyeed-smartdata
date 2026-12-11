'use client';

import { useEffect, useState } from 'react';
import { supabase } from './account';

type Entry = { id: string; description: string; reference: string; amount_kobo: string; created_at: string };
export type Snapshot = { balance_kobo: string; entries: Entry[] };

function naira(kobo: string) {
  const negative = kobo.startsWith('-');
  const digits = kobo.replace(/^-/, '').padStart(3, '0');
  const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (negative ? '−₦' : '₦') + whole + '.' + digits.slice(-2);
}

export function useWallet(userId: string, view: string) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const read = async () => {
      try {
        const result = await supabase().rpc('sayyeed_wallet_summary', {});
        if (result.error) throw result.error;
        if (active) { setData(result.data as Snapshot); setError(false); }
      } catch { if (active) { setData(null); setError(true); } }
    };
    void read();
    window.addEventListener('focus', read);
    return () => { active = false; window.removeEventListener('focus', read); };
  }, [userId, view, revision]);
  return { balance: data ? naira(data.balance_kobo) : error ? 'Unavailable' : 'Loading…',
    entries: data?.entries, error, refresh: () => setRevision(v => v + 1) };
}

export function WalletHistory({ wallet, full = false }: { wallet: ReturnType<typeof useWallet>; full?: boolean }) {
  const [older, setOlder] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(false);
  const [failed, setFailed] = useState(false);
  const [period,setPeriod]=useState('all');
  const [direction,setDirection]=useState('all');
  const [query,setQuery]=useState('');
  const entries = wallet.entries;
  if (!entries) return <div className="sdwalletempty" role="status">{wallet.error ?
    <><strong>Unable to load wallet activity</strong><button onClick={wallet.refresh}>Try again</button></> : 'Loading wallet activity…'}</div>;
  if (!entries.length && !full) return <div className="sdwalletempty"><strong>No transactions yet</strong></div>;
  const rows = full ? [...new Map([...entries, ...older].map(e => [e.id, e])).values()] : entries.slice(0, 3);
  async function loadMore() {
    setBusy(true); setFailed(false);
    try {
      const result = await supabase().rpc('sayyeed_wallet_summary', { before_id: rows[rows.length - 1].id });
      if (result.error) throw result.error;
      const next = (result.data as Snapshot).entries;
      setOlder(previous => [...previous, ...next]); setEnd(next.length < 25);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  const now = new Date();
  const start = new Date(now);
  if(period==='day') start.setHours(0,0,0,0);
  if(period==='week') {start.setHours(0,0,0,0);start.setDate(start.getDate()-6);}
  if(period==='month') {start.setDate(1);start.setHours(0,0,0,0);}
  if(period==='year') {start.setMonth(0,1);start.setHours(0,0,0,0);}
  const scoped = rows.filter(e=>period==='all'||new Date(e.created_at)>=start);
  const incoming=scoped.filter(e=>BigInt(e.amount_kobo)>BigInt(0));
  const outgoing=scoped.filter(e=>BigInt(e.amount_kobo)<BigInt(0));
  const sum=(items:Entry[])=>items.reduce((total,e)=>total+BigInt(e.amount_kobo),BigInt(0));
  const credit=sum(incoming), debit=-sum(outgoing);
  const visible=full?scoped.filter(e=>(direction==='all'||(direction==='in'?BigInt(e.amount_kobo)>BigInt(0):BigInt(e.amount_kobo)<BigInt(0)))&& (e.description+' '+e.reference).toLowerCase().includes(query.trim().toLowerCase())):rows;
  const categories=new Map<string,bigint>();
  for(const e of outgoing){const d=e.description.toLowerCase();const category=[['airtime','Airtime'],['data','Data'],['electric','Electricity'],['cable','Cable TV'],['withdraw','Withdrawal'],['transfer','Transfer'],['exam','Exam PIN']].find(([k])=>d.includes(k))?.[1]||'Other';categories.set(category,(categories.get(category)||BigInt(0))-BigInt(e.amount_kobo));}
  const palette=['#c50030','#790018','#ff6689','#a63d57','#e9a3b4','#65434e','#f1c9d4','#9c5970'];
  const breakdown=[...categories].sort((a,b)=>a[1]>b[1]?-1:a[1]<b[1]?1:0);
  let offset=0;
  const segments=breakdown.map(([name,amount],i)=>{const size=debit?Number(amount*BigInt(10000)/debit)/100:0;const item={name,amount,size,offset,color:palette[i%palette.length]};offset+=size;return item;});
  const days=Array.from({length:7},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()-6+i);const key=d.toLocaleDateString('en-NG');const entriesForDay=scoped.filter(e=>new Date(e.created_at).toLocaleDateString('en-NG')===key);return {label:d.toLocaleDateString('en-NG',{weekday:'short'}),credit:Number(sum(entriesForDay.filter(e=>BigInt(e.amount_kobo)>BigInt(0))))/100,debit:Number(-sum(entriesForDay.filter(e=>BigInt(e.amount_kobo)<BigInt(0))))/100};});
  const peak=Math.max(1,...days.flatMap(d=>[d.credit,d.debit]));
  const line=(kind:'credit'|'debit')=>days.map((d,i)=>(i===0?'M':'L')+(36+i*44)+' '+(116-d[kind]/peak*90)).join(' ');
  function exportReport(){const safe=(v:string)=>'"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"';const csv=['Description,Reference,Date,Amount (NGN)',...visible.map(e=>[e.description,e.reference,e.created_at,(Number(e.amount_kobo)/100).toFixed(2)].map(safe).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='sayyeed-transactions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <div className={full?'sdanalytics':undefined}>{full&&<>
    <div className="sdanalytics-hero"><small>YOUR FINANCIAL OVERVIEW</small><h2>Analytics</h2><p>Track your wallet activity and spending</p></div><div className="sdanalytics-controls"><label>Period<select value={period} onChange={e=>setPeriod(e.target.value)}>{[['all','All time'],['day','Today'],['week','Last 7 days'],['month','This month'],['year','This year']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><button type="button" onClick={wallet.refresh}>Refresh ↻</button><button type="button" onClick={exportReport}>Export ↓</button></div>
    <div className="sdanalytics-metrics">{[['Money in',naira(credit.toString())],['Money out',naira(debit.toString())],['Net movement',naira((credit-debit).toString())],['Transactions',String(scoped.length)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <div className="sdanalytics-visuals"><section className="sdanalytics-chart sd-donut"><h3>Spending by service</h3><div className="sd-donut-wrap"><svg viewBox="0 0 120 120" role="img" aria-label="Spending distribution"><circle cx="60" cy="60" r="45" fill="none" stroke="#f3e2e8" strokeWidth="17"/>{segments.map(x=><circle key={x.name} cx="60" cy="60" r="45" fill="none" stroke={x.color} strokeWidth="17" pathLength="100" strokeDasharray={x.size+" "+(100-x.size)} strokeDashoffset={-x.offset} transform="rotate(-90 60 60)"/>)}</svg><div><small>Total spent</small><strong>{naira(debit.toString())}</strong></div></div>{segments.map(x=><div className="sd-chart-legend" key={x.name}><i style={{background:x.color}}/><span>{x.name}</span><b>{x.size.toFixed(1)}%</b></div>)}</section><section className="sdanalytics-chart sd-trend"><h3>Wallet activity</h3><small>Last 7 days · selected period</small><div className="sd-chart-key"><span>● Money in</span><span>● Money out</span></div><svg viewBox="0 0 320 145" role="img" aria-label="Daily credits and debits">{[26,56,86,116].map(y=><line key={y} x1="36" x2="300" y1={y} y2={y} stroke="#e9d7df" strokeDasharray="3 4"/>)}<path d={line("credit")} fill="none" stroke="#15803d" strokeWidth="2.6"/><path d={line("debit")} fill="none" stroke="#c50030" strokeWidth="2.6"/>{days.map((d,i)=><g key={i}><circle cx={36+i*44} cy={116-d.credit/peak*90} r="2.5" fill="#15803d"/><circle cx={36+i*44} cy={116-d.debit/peak*90} r="2.5" fill="#c50030"/><text x={36+i*44} y="136" fontSize="9" textAnchor="middle" fill="#74666d">{d.label}</text></g>)}<text x="3" y="22" fontSize="9" fill="#74666d">₦{peak.toLocaleString("en-NG",{maximumFractionDigits:0})}</text><text x="9" y="119" fontSize="9" fill="#74666d">₦0</text></svg></section></div><section className="sdanalytics-chart"><h3>Spending breakdown</h3>{!categories.size?<p>No outgoing transactions in this period.</p>:[...categories].sort((a,b)=>a[1]>b[1]?-1:a[1]<b[1]?1:0).map(([name,amount])=><div key={name}><span>{name}<strong>{naira(amount.toString())}</strong></span><progress max={100} value={debit?Number(amount*BigInt(10000)/debit)/100:0}/></div>)}</section>
    <p className="sdanalytics-note">Based on loaded wallet ledger entries ({rows.length}). {rows.length>=25&&!end?'Load older transactions to extend the analysis.':''} Pending, failed and refunded status is not supplied by this ledger.</p>
    <input className="sdanalytics-search" aria-label="Search transactions" placeholder="Search description or reference" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="sdanalytics-tabs">{[['all','All'],['in','Money in'],['out','Money out']].map(([v,t])=><button key={v} type="button" aria-pressed={direction===v} onClick={()=>setDirection(v)}>{t}</button>)}</div>
    {!visible.length&&<div className="sdwalletempty">No matching transactions</div>}
  </>}{visible.map(entry => <div className="sdwalletrow" key={entry.id}><span><strong>{entry.description}</strong>
    <small>{new Date(entry.created_at).toLocaleDateString('en-NG')} · {entry.reference}</small></span>
    <strong>{naira(entry.amount_kobo)}</strong>{full&&<details><summary>Details</summary><p>Reference: {entry.reference}</p><p>Date: {new Date(entry.created_at).toLocaleString("en-NG")}</p><p>Direction: {BigInt(entry.amount_kobo)>BigInt(0)?"Credit":"Debit"}</p></details>}</div>)}
    {full && rows.length >= 25 && !end && <button disabled={busy} onClick={loadMore}>{busy ? 'Loading…' : 'Load older transactions'}</button>}
    {failed && <p role="status">Unable to load older transactions. Try again.</p>}</div>;
}
