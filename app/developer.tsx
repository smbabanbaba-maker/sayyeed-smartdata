'use client';
import {useCallback,useEffect,useState} from 'react';
import {supabase} from './account';

type KeyRow={id:string;label:string;key_prefix:string;environment:string;last_used_at:string|null;revoked_at:string|null;created_at:string};
type TxRow={reference:string;service:string;amount_kobo:number;status:string;created_at:string};
type UsageRow={method:string;path:string;response_status:number;latency_ms:number;created_at:string};
type Developer={company_name:string;status:string;environment:string;rate_limit_per_minute:number};
type Dashboard={developer:Developer;wallet:{balance_kobo:number;currency:string}|null;keys:KeyRow[];transactions:TxRow[];usage:UsageRow[]};
const edgeName='developer-api';
const money=(kobo:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format((kobo||0)/100);
function Icon({name}:{name:string}){const p:Record<string,string>={book:'M3 4h8v16H3z M13 4h8v16h-8z',code:'m8 6-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',key:'M15 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12 M10 12l-8 8v2h5v-3h3',hook:'M12 3v6 M5 21l4-7 M19 21l-4-7 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',chart:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16V4',history:'M3 12a9 9 0 1 0 3-7 M3 3v6h6',shield:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',tag:'M3 3h9l9 9-9 9-9-9z M7 7h.01'};return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={p[name]||p.code}/></svg>}

export default function DeveloperPortal({go}:{go:(v:string)=>void}){
 const [tab,setTab]=useState('Overview');
 const [company,setCompany]=useState('');
 const [website,setWebsite]=useState('');
 const [label,setLabel]=useState('Default sandbox key');
 const [dashboard,setDashboard]=useState<Dashboard|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [newSecret,setNewSecret]=useState('');
 const [showSecret,setShowSecret]=useState(false);
 const [status,setStatus]=useState('Checking API…');

 const invoke=useCallback(async(body:Record<string,unknown>)=>{
   const {data,error}=await supabase().functions.invoke(edgeName,{body});
   if(error) throw new Error(error.message||'Developer API request failed');
   if(data?.error) throw new Error(String(data.error));
   return data;
 },[]);
 const load=useCallback(async()=>{
   setLoading(true);setError('');
   try{
     const {data,error}=await supabase().functions.invoke(edgeName,{body:{action:'dashboard'}});
     if(error) throw error;
     if(data?.error) throw new Error(String(data.error));
     setDashboard(data as Dashboard);
     setCompany(data.developer?.company_name||'');
   }catch(e){
     const message=e instanceof Error?e.message:'Could not load developer profile';
     if(message.toLowerCase().includes('register as a developer')) setDashboard(null);
     else setError(message);
   }finally{setLoading(false)}
 },[]);
 useEffect(()=>{
   let active=true;
   if(active)setStatus('Sandbox API · API key required');
   void load();
   return()=>{active=false};
 },[load]);

 async function register(e:React.FormEvent){
   e.preventDefault();setBusy(true);setError('');setNotice('');
   try{await invoke({action:'register',companyName:company,website:website||null});await load();setNotice('Developer profile created. You can now issue a sandbox API key.')}
   catch(err){setError(err instanceof Error?err.message:'Registration failed')}
   finally{setBusy(false)}
 }
 async function createKey(){
   setBusy(true);setError('');setNotice('');setNewSecret('');setShowSecret(false);
   try{const d=await invoke({action:'create_key',label});setNewSecret(d.key.secret);setShowSecret(true);await load();setNotice('Sandbox API key created. Copy it now; it cannot be displayed again.')}
   catch(err){setError(err instanceof Error?err.message:'Could not create API key')}
   finally{setBusy(false)}
 }
 async function revokeKey(id:string){
   if(!confirm('Revoke this API key? Existing integrations using it will stop authenticating.'))return;
   setBusy(true);setError('');
   try{await invoke({action:'revoke_key',keyId:id});await load();setNotice('API key revoked.')}
   catch(err){setError(err instanceof Error?err.message:'Could not revoke key')}
   finally{setBusy(false)}
 }
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setNotice('Copied to clipboard.')}catch{setNotice('Copy failed. Select and copy the text manually.')}}
 const menu=[['Overview','chart','Developer account and status'],['API Documentation','book','Available endpoints and examples'],['API Keys','key','Create and revoke sandbox keys'],['Webhooks','hook','Webhook setup status'],['Request Logs','history','Recent API requests'],['IP Whitelist','shield','Production network restrictions'],['API Pricing','tag','Provider-backed pricing']];
 return <div className="dv-portal">
  <div className="dv-hero"><div><small>DEVELOPER WORKSPACE</small><h2>EL SAYYEED SUB API</h2><p>Build and integrate digital services</p></div><img src="/sayyeed-icon.svg" alt="" width="50" height="50"/><span>{status} · Live transactions are not enabled</span></div>
  {error&&<div className="dv-card" role="alert"><strong>Notice</strong><p>{error}</p></div>}
  {notice&&<div className="dv-card" role="status"><p>{notice}</p></div>}
  {loading?<div className="dv-card"><p>Loading developer workspace…</p></div>:!dashboard?<div className="dv-card">
    <h3>Register as a developer</h3><p>Use your existing EL SAYYEED SUB account to create a developer profile. New accounts start in sandbox/pending mode.</p>
    <form onSubmit={register} className="dv-form">
      <label>Company or project name<input required minLength={2} maxLength={120} value={company} onChange={e=>setCompany(e.target.value)} placeholder="Your company name"/></label>
      <label>Website (optional)<input type="url" value={website} onChange={e=>setWebsite(e.target.value)} placeholder="https://example.com"/></label>
      <button className="dv-primary" disabled={busy||company.trim().length<2}>{busy?'Creating…':'Create developer profile'}</button>
    </form>
    <button className="dv-secondary" onClick={()=>go('Profile')}>Back to profile</button>
  </div>:<>
    <div className="dv-stats">{[['Account status',dashboard.developer.status],['Environment','Sandbox only'],['Wallet balance',money(dashboard.wallet?.balance_kobo||0)],['Rate limit',dashboard.developer.rate_limit_per_minute+'/min']].map(([a,b])=><div key={a}><small>{a}</small><strong>{b}</strong></div>)}</div>
    <div className="dv-card"><h3>{dashboard.developer.company_name}</h3><p>Developer account status: <b>{dashboard.developer.status}</b>. Live API access is disabled until manual approval and verified supplier integration.</p><div className="dv-copy"><code>https://elsayyeedsub.com.ng/api/v1</code><button onClick={()=>void copy('https://elsayyeedsub.com.ng/api/v1')}>Copy</button></div></div>
    <div className="dv-card dv-menu">{menu.map(([title,icon,desc])=><button key={title} onClick={()=>setTab(title)}><span className="dv-icon"><Icon name={icon}/></span><span><strong>{title}</strong><small>{desc}</small></span><b>›</b></button>)}</div>
    {tab==='Overview'&&<div className="dv-card"><h3>Quick start</h3><p>1. Create a sandbox key. 2. Keep it on your server only. 3. Send it in the Authorization header. 4. Test the authenticated status and catalogue endpoints. Sandbox requests are simulations only; no real purchases or wallet deductions occur.</p><button className="dv-primary" onClick={()=>setTab('API Keys')}>Manage API keys</button></div>}
    {tab==='API Keys'&&<div className="dv-card"><h3>Sandbox API keys</h3><p>Keys are stored as SHA-256 hashes. The full secret is shown only once after creation. Never put it in browser code or public repositories.</p><label>Key label<input value={label} onChange={e=>setLabel(e.target.value)} maxLength={80}/></label><button className="dv-primary" disabled={busy||dashboard.developer.status==='suspended'||dashboard.developer.status==='rejected'} onClick={()=>void createKey()}>{busy?'Working…':'Create sandbox API key'}</button>
      {showSecret&&newSecret&&<div className="dv-card"><strong>Copy your new key now</strong><pre>{newSecret}</pre><button className="dv-secondary" onClick={()=>void copy(newSecret)}>Copy secret key</button><button className="dv-secondary" onClick={()=>{setNewSecret('');setShowSecret(false)}}>I have saved it</button></div>}
      {(dashboard.keys||[]).length===0?<p>No keys created yet.</p>:dashboard.keys.map(k=><div className="dv-log" key={k.id}><strong>{k.label} · {k.environment}</strong><small>{k.key_prefix}… · {new Date(k.created_at).toLocaleString()} · {k.revoked_at?'Revoked':'Active'}</small>{!k.revoked_at&&<button className="dv-secondary" disabled={busy} onClick={()=>void revokeKey(k.id)}>Revoke key</button>}</div>)}
    </div>}
    {tab==='API Documentation'&&<div className="dv-card"><h3>API v1 documentation</h3><p>Base URL: https://elsayyeedsub.com.ng/api/v1</p><div className="dv-endpoint"><b>GET</b><code>/status</code></div><p>Returns API name, version, environment and live-purchase availability.</p><div className="dv-endpoint"><b>GET</b><code>/catalog</code></div><p>Returns the service directory. Services marked integration_required are not live.</p><p><b>Authentication:</b> Send your sandbox key as <code>Authorization: Bearer YOUR_API_KEY</code>. Keep the key on your backend server; never expose it in browser or mobile app code. Every request is authenticated and usage-logged.</p><div className="dv-endpoint"><b>POST</b><code>/sandbox</code></div><p>Simulation only. Uses the reserved test phone range 08000000000–08000000009. It never charges or delivers real data.</p><pre>{'curl https://elsayyeedsub.com.ng/api/v1/status \\\n  -H "Authorization: Bearer ess_test_YOUR_KEY"\n\ncurl https://elsayyeedsub.com.ng/api/v1/catalog \\\n  -H "Authorization: Bearer ess_test_YOUR_KEY"\n\ncurl -X POST https://elsayyeedsub.com.ng/api/v1/sandbox \\\n  -H "Authorization: Bearer ess_test_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"service":"data","network":"MTN","phone":"08000000000"}\''}</pre><button className="dv-secondary" onClick={()=>void copy('curl https://elsayyeedsub.com.ng/api/v1/status -H "Authorization: Bearer ess_test_YOUR_KEY"\ncurl https://elsayyeedsub.com.ng/api/v1/catalog -H "Authorization: Bearer ess_test_YOUR_KEY"')}>Copy examples</button><p><b>Live transactions:</b> Not enabled. Real purchases, live keys, wallet charging, supplier fulfilment and refunds remain disabled until provider integrations and settlement controls are verified.</p></div>}
    {tab==='Request Logs'&&<div className="dv-card"><h3>Recent API usage</h3>{dashboard.usage.length?dashboard.usage.map((u,i)=><div className="dv-log" key={i}><strong>{u.method} {u.path} · {u.response_status}</strong><small>{u.latency_ms} ms · {new Date(u.created_at).toLocaleString()}</small></div>):<p>No API requests recorded yet.</p>}</div>}
    {tab==='Webhooks'&&<div className="dv-card"><h3>Webhooks</h3><p>Webhook storage and delivery retry records are prepared. Endpoint registration, signature delivery and retry worker are not activated yet.</p><button className="dv-primary" disabled>Awaiting webhook delivery service</button></div>}
    {tab==='IP Whitelist'&&<div className="dv-card"><h3>IP restrictions</h3><p>Production IP allowlisting is not enabled. Do not use a production key; live credentials are not issued.</p></div>}
    {tab==='API Pricing'&&<div className="dv-card"><h3>API pricing</h3><p>Prices will be published only from verified supplier catalogs and approved markup rules. No unverified price is shown as live.</p></div>}
    <button className="dv-secondary" onClick={()=>setTab('Overview')}>‹ Developer overview</button>
    <button className="dv-secondary" onClick={()=>go('Profile')}>Back to profile</button>
  </>}
 </div>;
}
