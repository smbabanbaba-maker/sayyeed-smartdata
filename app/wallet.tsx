'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './account';
import Receipt from './receipt';
import FinancialReport from './financial-report';

type Entry = { id: string; description: string; reference: string; amount_kobo: string; created_at: string };
const retailDescription=(value:string)=>value.replace(/^(?:Paystack|Nomba|Faiz|Tosy|Bilal)\s+/i,'');
export type Snapshot = { balance_kobo: string; entries: Entry[] };

function naira(kobo: string) {
  const negative = kobo.startsWith('-');
  const digits = kobo.replace(/^-/, '').padStart(3, '0');
  const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (negative ? '−₦' : '₦') + whole + '.' + digits.slice(-2);
}

export function useWallet(userId: string, view: string) {
  const cacheKey='sayyeed:wallet-snapshot:'+userId;
  const [data,setData]=useState<Snapshot|null>(()=>{if(typeof window==='undefined')return null;try{const raw=sessionStorage.getItem(cacheKey);return raw?JSON.parse(raw) as Snapshot:null}catch{return null}});
  const [error,setError]=useState(false);
  const [revision,setRevision]=useState(0);
  const [depositReview,setDepositReview]=useState<{count:number;items:{gross_kobo:number;created_at:string}[]}|null>(null);
  const read=useCallback(async()=>{
    try{
      const result=await supabase().rpc('sayyeed_wallet_summary',{});
      if(result.error)throw result.error;
      const snapshot=result.data as Snapshot;
      const clean={...snapshot,entries:(snapshot.entries||[]).map(e=>({...e,description:retailDescription(e.description),reference:/^(?:paystack|nomba|faiz|tosy|bilal):/i.test(e.reference)?e.id:e.reference}))};
      setData(clean);setError(false);
      try{sessionStorage.setItem(cacheKey,JSON.stringify(clean))}catch{}
    }catch{setError(true)}
  },[cacheKey]);
  // Fetch the wallet once per signed-in user, not every time the user changes tabs.
  useEffect(()=>{void read();window.addEventListener('focus',read);return()=>window.removeEventListener('focus',read)},[read,revision]);
  useEffect(()=>{
    if(!['Wallet','Fund Wallet'].includes(view))return;
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void read()},30000);
    return()=>window.clearInterval(timer);
  },[view,read]);
  useEffect(()=>{
    let active=true;
    if(!['Wallet','Fund Wallet','Transactions'].includes(view)){setDepositReview(null);return}
    const checkPending=async()=>{
      try{
        const {data:{session}}=await supabase().auth.getSession();
        if(!session||session.user.id!==userId)return;
        const r=await fetch('/api/account/deposit-review',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
        if(!r.ok)throw Error();
        const value=await r.json();
        if(active)setDepositReview(value);
      }catch{if(active)setDepositReview(null)}
    };
    void checkPending();
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void checkPending()},30000);
    return()=>{active=false;window.clearInterval(timer)};
  },[userId,view]);
  const refresh=async()=>{window.dispatchEvent(new Event('sayyeed:refresh-start'));try{await read();}finally{window.dispatchEvent(new Event('sayyeed:refresh-finish'));}};
  return {balance:data?naira(data.balance_kobo):error?'Unavailable':'Loading…',userId,entries:data?.entries,depositReview,error,refresh};
}

function ServiceCodes({uid}:{uid:string}){
 const [codes,setCodes]=useState<{order_ref:string;service:string;details:{pin:string;serial?:string}[];created_at:string}[]>([]);
 const [open,setOpen]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{setCodes([]);setOpen(false);setError(false)},[uid]);
 async function reveal(){if(open){setOpen(false);setCodes([]);return;}setError(false);try{const {data}=await supabase().auth.getSession();if(!data.session||data.session.user.id!==uid)throw Error('Sign in');const r=await fetch('/api/service-receipts',{headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store'});if(!r.ok)throw Error('Unavailable');const v=await r.json();setCodes(v.items||[]);setOpen(true)}catch{setError(true)}}
 return <section className="sdwalletgroup"><button type="button" className="outline" onClick={()=>void reveal()}>{open?'Hide purchased PINs':'View purchased PINs'}</button>{error&&<p>Unable to load purchased PINs. Try again.</p>}{open&&<div>{codes.length===0?<p>No purchased PINs yet.</p>:codes.map(r=><div className="sdwalletempty" key={r.order_ref}><strong>{r.service}</strong><small>{new Date(r.created_at).toLocaleString('en-NG')}</small>{r.details.map((d,i)=><div key={i}><p>PIN: {d.pin}</p>{d.serial&&<p>Serial: {d.serial}</p>}<button type="button" onClick={()=>void navigator.clipboard.writeText(d.pin)}>Copy PIN</button></div>)}</div>)}</div>}</section>
}
export function WalletHistory({ wallet, full = false }: { wallet: ReturnType<typeof useWallet>; full?: boolean }) {
  const [reportOpen,setReportOpen]=useState(false);
  const [selectedReceipt,setSelectedReceipt]=useState<Entry|null>(null);
  const [older, setOlder] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(false);
  const [failed, setFailed] = useState(false);
  const [period,setPeriod]=useState('all');
  const [direction,setDirection]=useState('all');
  const [query,setQuery]=useState('');
  const [tab,setTab]=useState('Overview');
  const [privateMode,setPrivateMode]=useState(false);
  const [budget,setBudget]=useState('');
  const [calendarDay,setCalendarDay]=useState('');
  const [budgetReady,setBudgetReady]=useState(false);
  useEffect(()=>{if(!full)return;try{setBudget(localStorage.getItem('sayyeed:budget:'+wallet.userId)||'');}catch{}setBudgetReady(true);},[full,wallet.userId]);
  function changeBudget(value:string){setBudget(value);try{if(budgetReady)localStorage.setItem('sayyeed:budget:'+wallet.userId,value);}catch{}}
  const entries = wallet.entries;
  if (!entries) return <div className="sdwalletempty" role="status">{wallet.error ?
    <><strong>Unable to load wallet activity</strong><button onClick={wallet.refresh}>Try again</button></> : 'Loading wallet activity…'}</div>;
  const review=wallet.depositReview;
  const pendingDeposits=review&&review.count>0?<div className="sdwalletempty" role="status"><strong>{review.count} bank {review.count===1?'deposit':'deposits'} awaiting review</strong><small>Not included in your wallet balance. Contact Support for assistance; do not repeat the transfer while it is being reviewed.</small>{review.items.map((p,i)=><small key={p.created_at+i}>{naira(String(p.gross_kobo))} · {new Date(p.created_at).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos'})}</small>)}</div>:null;
  if (!entries.length && !full) return pendingDeposits||<div className="sdwalletempty"><strong>No transactions yet</strong></div>;
  const rows = full ? [...new Map([...entries, ...older].map(e => [e.id, e])).values()] : entries.slice(0, 3);
  // A matching refund ledger entry is the authoritative wallet outcome for a data order.
  // Keep the original debit visible, but label it refunded instead of implying it is still paid.
  const refundRefs = new Set(rows.filter(e=>e.reference.startsWith('refund:')).map(e=>e.reference.slice('refund:'.length)));
  const isRefunded = (entry:Entry) => entry.reference.startsWith('order:') && refundRefs.has(entry.reference.slice('order:'.length));

  async function loadAllOlder() {
    if (busy || end || !rows.length) return;
    setBusy(true); setFailed(false);
    try {
      let cursor = rows[rows.length - 1].id;
      const collected: Entry[] = [];
      let finished = false;
      // Walk the existing keyset-paginated wallet RPC; never skip or duplicate entries.
      while (!finished) {
        const result = await supabase().rpc('sayyeed_wallet_summary', { before_id: cursor });
        if (result.error) throw result.error;
        const page = ((result.data as Snapshot).entries || []).map(e=>({...e,description:retailDescription(e.description),reference:/^(?:paystack|nomba|faiz|tosy|bilal):/i.test(e.reference)?e.id:e.reference}));
        if (!page.length) { finished = true; break; }
        collected.push(...page);
        cursor = page[page.length - 1].id;
        finished = page.length < 25;
      }
      setOlder(previous => [...previous, ...collected]);
      setEnd(true);
    } catch { setFailed(true); } finally { setBusy(false); }
  }

  async function loadMore() {
    setBusy(true); setFailed(false);
    try {
      const result = await supabase().rpc('sayyeed_wallet_summary', { before_id: rows[rows.length - 1].id });
      if (result.error) throw result.error;
      const next = (result.data as Snapshot).entries.map(e=>({...e,description:retailDescription(e.description),reference:/^(?:paystack|nomba|faiz|tosy|bilal):/i.test(e.reference)?e.id:e.reference}));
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
  const visible=full?scoped.filter(e=>(!calendarDay||new Date(e.created_at).toLocaleDateString('en-NG')===calendarDay)&&(direction==='all'||(direction==='in'?BigInt(e.amount_kobo)>BigInt(0):BigInt(e.amount_kobo)<BigInt(0)))&& (e.description+' '+e.reference).toLowerCase().includes(query.trim().toLowerCase())):rows;
  const categories=new Map<string,bigint>();
  for(const e of outgoing){const d=e.description.toLowerCase();const category=[['airtime','Airtime'],['data','Data'],['electric','Electricity'],['cable','Cable TV'],['withdraw','Withdrawal'],['transfer','Transfer'],['exam','Exam PIN']].find(([k])=>d.includes(k))?.[1]||'Other';categories.set(category,(categories.get(category)||BigInt(0))-BigInt(e.amount_kobo));}
  const monthStart=new Date(now.getFullYear(),now.getMonth(),1);
  const previousStart=new Date(now.getFullYear(),now.getMonth()-1,1);
  const currentOut=rows.filter(e=>new Date(e.created_at)>=monthStart&&BigInt(e.amount_kobo)<BigInt(0));
  const previousOut=rows.filter(e=>new Date(e.created_at)>=previousStart&&new Date(e.created_at)<monthStart&&BigInt(e.amount_kobo)<BigInt(0));
  const currentTotal=-sum(currentOut), previousTotal=-sum(previousOut);
  const complete=entries.length<25||end;
  const priorComparable=-sum(previousOut.filter(e=>new Date(e.created_at).getDate()<=now.getDate()));
  const comparison=complete&&priorComparable>BigInt(0)?Number((currentTotal-priorComparable)*BigInt(1000)/priorComparable)/10:null;
  const forecast=complete&&currentOut.length?Number(currentTotal)/100/Math.max(1,now.getDate())*new Date(now.getFullYear(),now.getMonth()+1,0).getDate():null;
  const budgetValue=Number(budget);
  const budgetPercent=budgetValue>0?Number(currentTotal)/100/budgetValue*100:0;
  const networkCounts=new Map<string,number>();
  for(const e of scoped){const network=e.description.match(/\b(MTN|Airtel|Glo|9mobile|T2|Vitel|Smile|Spectranet)\b/i)?.[1];if(network){const k=network.toUpperCase();networkCounts.set(k,(networkCounts.get(k)||0)+1);}}
  const calendar=Array.from({length:new Date(now.getFullYear(),now.getMonth()+1,0).getDate()},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth(),i+1);const key=d.toLocaleDateString('en-NG');return {day:i+1,key,count:rows.filter(e=>new Date(e.created_at).toLocaleDateString('en-NG')===key).length};});
  const money=(value:bigint)=>privateMode?'₦ •••••':naira(value.toString());
  const palette=['#c50030','#790018','#ff6689','#a63d57','#e9a3b4','#65434e','#f1c9d4','#9c5970'];
  const breakdown=[...categories].sort((a,b)=>a[1]>b[1]?-1:a[1]<b[1]?1:0);
  let offset=0;
  const segments=breakdown.map(([name,amount],i)=>{const size=debit?Number(amount*BigInt(10000)/debit)/100:0;const item={name,amount,size,offset,color:palette[i%palette.length]};offset+=size;return item;});
  const days=Array.from({length:7},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()-6+i);const key=d.toLocaleDateString('en-NG');const entriesForDay=scoped.filter(e=>new Date(e.created_at).toLocaleDateString('en-NG')===key);return {label:d.toLocaleDateString('en-NG',{weekday:'short'}),credit:Number(sum(entriesForDay.filter(e=>BigInt(e.amount_kobo)>BigInt(0))))/100,debit:Number(-sum(entriesForDay.filter(e=>BigInt(e.amount_kobo)<BigInt(0))))/100};});
  const peak=Math.max(1,...days.flatMap(d=>[d.credit,d.debit]));
  const line=(kind:'credit'|'debit')=>days.map((d,i)=>(i===0?'M':'L')+(36+i*44)+' '+(116-d[kind]/peak*90)).join(' ');
  function receipt(entry:Entry){if(!privateMode)setSelectedReceipt(entry);}
  function exportReport(){if(privateMode)return;const safe=(v:string)=>'"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"';const csv=['Description,Reference,Date,Amount (NGN)',...visible.map(e=>[e.description,e.reference,e.created_at,(Number(e.amount_kobo)/100).toFixed(2)].map(safe).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='sayyeed-transactions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <div className={full?'sdanalytics':undefined}>{pendingDeposits}{full&&<>
    <div className="sdanalytics-hero"><small>EL SAYYEED SUB · DIGITAL WALLET</small><h2>Financial overview</h2><p>Live view of your money in, money out and spending patterns.</p><span className="sdanalytics-live"><i/> Wallet activity</span></div><div className="sdanalytics-controls"><label>Period<select value={period} onChange={e=>setPeriod(e.target.value)}>{[['all','All time'],['day','Today'],['week','Last 7 days'],['month','This month'],['year','This year']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><button type="button" onClick={wallet.refresh}>Refresh ↻</button><button type="button" disabled={privateMode} onClick={()=>setReportOpen(true)}>Export ↓</button></div>
    <div className="sd-intel-nav">{['Overview','History','Insights','Reports'].map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <button className="sd-privacy" type="button" aria-pressed={privateMode} onClick={()=>setPrivateMode(v=>!v)}>{privateMode?'Show financial amounts':'Hide financial amounts'}</button>
    {tab==='Overview'&&<>
    <div className="sdanalytics-metrics">{[['Money in',money(credit)],['Money out',money(debit)],['Net movement',money(credit-debit)],['Transactions',String(scoped.length)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <div className="sdanalytics-visuals" hidden={privateMode}><section className="sdanalytics-chart sd-donut"><h3>Spending by service</h3><div className="sd-donut-wrap"><svg viewBox="0 0 120 120" role="img" aria-label="Spending distribution"><circle cx="60" cy="60" r="45" fill="none" stroke="#f3e2e8" strokeWidth="17"/>{segments.map(x=><circle key={x.name} cx="60" cy="60" r="45" fill="none" stroke={x.color} strokeWidth="17" pathLength="100" strokeDasharray={x.size+" "+(100-x.size)} strokeDashoffset={-x.offset} transform="rotate(-90 60 60)"/>)}</svg><div><small>Total spent</small><strong>{naira(debit.toString())}</strong></div></div>{segments.map(x=><div className="sd-chart-legend" key={x.name}><i style={{background:x.color}}/><span>{x.name}</span><b>{x.size.toFixed(1)}%</b></div>)}</section><section className="sdanalytics-chart sd-trend"><h3>Wallet activity</h3><small>Last 7 days · selected period</small><div className="sd-chart-key"><span>● Money in</span><span>● Money out</span></div><svg viewBox="0 0 320 145" role="img" aria-label="Daily credits and debits">{[26,56,86,116].map(y=><line key={y} x1="36" x2="300" y1={y} y2={y} stroke="#e9d7df" strokeDasharray="3 4"/>)}<path d={line("credit")} fill="none" stroke="#15803d" strokeWidth="2.6"/><path d={line("debit")} fill="none" stroke="#c50030" strokeWidth="2.6"/>{days.map((d,i)=><g key={i}><circle cx={36+i*44} cy={116-d.credit/peak*90} r="2.5" fill="#15803d"/><circle cx={36+i*44} cy={116-d.debit/peak*90} r="2.5" fill="#c50030"/><text x={36+i*44} y="136" fontSize="9" textAnchor="middle" fill="#74666d">{d.label}</text></g>)}<text x="3" y="22" fontSize="9" fill="#74666d">₦{peak.toLocaleString("en-NG",{maximumFractionDigits:0})}</text><text x="9" y="119" fontSize="9" fill="#74666d">₦0</text></svg></section></div><section className="sdanalytics-chart" hidden={privateMode}><h3>Spending breakdown</h3>{!categories.size?<p>No outgoing transactions in this period.</p>:[...categories].sort((a,b)=>a[1]>b[1]?-1:a[1]<b[1]?1:0).map(([name,amount])=><div key={name}><span>{name}<strong>{money(amount)}</strong></span><progress max={100} value={debit?Number(amount*BigInt(10000)/debit)/100:0}/></div>)}</section>
    <section className="sdanalytics-chart"><h3>Transaction performance</h3><p>{scoped.length} posted wallet entries</p><small>Success rate, pending, failed and refunded counts require provider status records.</small></section>
    </>}
    {tab==='Insights'&&<div className="sd-insight-grid">
      <section className="sdanalytics-chart"><h3>Smart spending insights</h3><p>{comparison===null?'Not enough complete historical data to compare months.':Math.abs(comparison).toFixed(1)+'% '+(comparison>=0?'increase':'decrease')+' in money out versus the same elapsed days of last month.'}</p><small>Rule-based analysis of recorded wallet debits, not AI-generated advice.</small></section>
      <section className="sdanalytics-chart"><h3>Monthly spending forecast</h3><strong>{privateMode?'Hidden':forecast===null?'Not enough data':forecast.toLocaleString('en-NG',{style:'currency',currency:'NGN'})}</strong><small>Estimate based on average daily debits this month; not a guarantee.</small></section>
      <section className="sdanalytics-chart"><h3>Monthly budget</h3><label>Budget limit (₦)<input type="number" min="0" step="100" value={budget} onChange={e=>changeBudget(e.target.value)} placeholder="Enter monthly budget"/></label>{budgetValue>0&&!privateMode&&<><progress max={100} value={Math.min(100,budgetPercent)}/><strong>{budgetPercent.toFixed(1)}% used</strong><p>{budgetPercent>=100?'Budget limit reached.':budgetPercent>=80?'Approaching your budget limit.':'Within your budget limit.'}</p></>}<small>Budget saved on this device for your account; based on loaded ledger records.</small></section>
      <section className="sdanalytics-chart"><h3>Network intelligence</h3>{networkCounts.size?[...networkCounts].sort((a,b)=>b[1]-a[1]).map(([n,count])=><div key={n}><span>{n}<strong>{count} transactions</strong></span></div>):<p>No identifiable network records.</p>}</section>
      
      <section className="sdanalytics-chart"><h3>Activity calendar</h3><small>{now.toLocaleDateString('en-NG',{month:'long',year:'numeric'})} · Tap a day to view history</small><div className="sd-heatmap">{calendar.map(d=><button key={d.day} type="button" aria-label={d.key+': '+d.count+' transactions'} style={{background:d.count?'rgba(197,0,48,'+Math.min(.85,.16+d.count*.14)+')':undefined,color:d.count>=4?'white':undefined}} onClick={()=>{setCalendarDay(d.key);setPeriod('all');setTab('History')}}>{d.day}</button>)}</div></section>
    </div>}
    {tab==='Reports'&&<section className="sdanalytics-chart"><h3>Financial reports</h3><p>Export wallet entries for your selected period. Search and direction filters also apply.</p><button type="button" className="sd-report-button" disabled={privateMode} onClick={exportReport}>Download CSV statement</button><button type="button" className="sd-report-button" disabled={privateMode} onClick={()=>setReportOpen(true)}>Open premium financial report</button><small>Preview your report with charts, PNG summary, CSV and Print / Save as PDF. Reports contain loaded records only.</small></section>}
    <p className="sdanalytics-note">Based on loaded wallet ledger entries ({rows.length}). {rows.length>=25&&!end?'Load older transactions to extend the analysis.':''} Refunded orders are identified by matching each order debit with its refund ledger entry. Other provider states remain unconfirmed until a provider status record is available.</p>
    {tab==='History'&&<>{calendarDay&&<button type="button" onClick={()=>setCalendarDay('')}>Clear date: {calendarDay} ×</button>}<input className="sdanalytics-search" aria-label="Search transactions" placeholder="Search description or reference" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="sdanalytics-tabs">{[['all','All'],['in','Money in'],['out','Money out']].map(([v,t])=><button key={v} type="button" aria-pressed={direction===v} onClick={()=>setDirection(v)}>{t}</button>)}</div>
    {!visible.length&&<div className="sdwalletempty">No matching transactions</div>}</>}
  </>}{!full&&<div className="wallet-recent-list">{visible.map(entry=>{
    const received=BigInt(entry.amount_kobo)>BigInt(0);
    const date=new Date(entry.created_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'});
    const time=new Date(entry.created_at).toLocaleTimeString('en-NG',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Lagos'});
    return <button key={entry.id} type="button" className={'wallet-recent-transaction '+(received?'wallet-recent-credit':'wallet-recent-debit')} onClick={()=>receipt(entry)} aria-label={entry.description+', '+naira(entry.amount_kobo)+', view receipt'}>
      <span className="wallet-recent-icon" aria-hidden="true">{received?'↙':'↗'}</span>
      <span className="wallet-recent-meta"><strong>{entry.description}</strong><small>{date} · {time}</small></span>
      <span className="wallet-recent-amount"><strong>{received?'+':''}{naira(entry.amount_kobo)}</strong><small>{received?(entry.reference.startsWith('refund:')?'Refund':'Received'):(isRefunded(entry)?'Refunded':'Paid')}</small></span>
    </button>;
  })}</div>}{full&&tab==='History'&&visible.map(entry => {const incoming=BigInt(entry.amount_kobo)>BigInt(0);return <div className={"sdwalletrow sdwalletrow-digital "+(incoming?"is-credit":"is-debit")} key={entry.id}><span className="sdwalletrow-icon">{incoming?"↙":"↗"}</span><span className="sdwalletrow-main"><strong>{entry.description}</strong><small>{new Date(entry.created_at).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Lagos"})} · {new Date(entry.created_at).toLocaleTimeString("en-NG",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Lagos"})}</small><small className="sdwalletrow-reference">Ref: {entry.reference}</small></span><strong className="sdwalletrow-amount">{privateMode?"₦ •••••":(incoming?"+":"−")+naira(entry.amount_kobo.replace(/^-/,""))}</strong><details><summary>Details</summary><p>Reference: {entry.reference}</p><p>Date: {new Date(entry.created_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}</p><p>Direction: {incoming?"Credit":"Debit"}</p><button type="button" disabled={privateMode} onClick={()=>receipt(entry)}>View receipt</button></details></div>})}
    {full && rows.length >= 25 && !end && <div className="sdwallet-history-pagination"><button disabled={busy} onClick={loadMore}>{busy ? 'Loading…' : 'Load 25 older transactions'}</button><button disabled={busy} onClick={loadAllOlder}>{busy ? 'Loading…' : 'Search all older transactions (including refunds)'}</button></div>}
    {failed && <p role="status">Unable to load older transactions. Try again.</p>}{full&&!privateMode&&reportOpen&&<FinancialReport entries={visible} period={([["all","All time"],["day","Today"],["week","Last 7 days"],["month","This month"],["year","This year"]].find(([v])=>v===period)?.[1]||period)+(calendarDay?" · "+calendarDay:"")+(direction!=="all"?" · "+(direction==="in"?"Money in":"Money out"):"")+(query?" · Search filtered":"")} complete={complete} balance={wallet.balance} close={()=>setReportOpen(false)}/>} {!privateMode&&selectedReceipt&&<Receipt description={selectedReceipt.description} reference={selectedReceipt.reference} date={new Date(selectedReceipt.created_at).toLocaleString('en-NG')} amount={naira(selectedReceipt.amount_kobo)} direction={BigInt(selectedReceipt.amount_kobo)>BigInt(0)?'Credit':'Debit'} close={()=>setSelectedReceipt(null)}/>}</div>;
}
