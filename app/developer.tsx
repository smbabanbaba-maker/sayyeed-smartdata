'use client';
import {useEffect,useState} from 'react';

type Entry={time:string;method:string;code:number;reference:string};
const menus=[['API Documentation','book','Endpoint reference and examples'],['Sandbox Testing','code','Test requests without charges'],['API Keys','key','Production credentials'],['Webhooks','hook','Event delivery configuration'],['API Analytics','chart','Sandbox session metrics'],['Request Logs','history','Sandbox session request history'],['IP Whitelist','shield','Production access restrictions'],['API Pricing','tag','Service pricing and fees']];
const paths:Record<string,string>={book:'M3 4h8v16H3z M13 4h8v16h-8z',code:'m8 6-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',key:'M15 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12 M10 12l-8 8v2h5v-3h3',hook:'M12 3v6 M5 21l4-7 M19 21l-4-7 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',chart:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16V4',history:'M3 12a9 9 0 1 0 3-7 M3 3v6h6 M12 7v5l4 2',shield:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',tag:'M3 3h9l9 9-9 9-9-9z M7 7h.01'};
function I({name}:{name:string}){return <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]||paths.code}/></svg>}

export default function DeveloperPortal({go}:{go:(v:string)=>void}){
 const [tab,setTab]=useState('Developer API');
 const [base,setBase]=useState('/api/v1');
 const [service,setService]=useState('data');
 const [network,setNetwork]=useState('MTN');
 const [phone,setPhone]=useState('08000000000');
 const [result,setResult]=useState('');
 const [busy,setBusy]=useState(false);
 const [logs,setLogs]=useState<Entry[]>([]);
 const [notice,setNotice]=useState('');
 const [sandboxAvailable,setSandboxAvailable]=useState<boolean|null>(null);

 useEffect(()=>{
  let active=true;
  setBase(location.origin+'/api/v1');
  void fetch('/api/v1/status',{cache:'no-store'}).then(async response=>{
   const status=await response.json();
   if(!response.ok)throw Error('Status unavailable');
   if(active)setSandboxAvailable(status.environment==='sandbox'&&status.livePurchases===false);
  }).catch(()=>{if(active)setSandboxAvailable(false)});
  return()=>{active=false};
 },[]);

 const ok=logs.filter(x=>x.code>=200&&x.code<300).length;
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setNotice('Copied')}catch{setNotice('Copy unavailable; select the text manually.')}}
 async function test(method:'GET'|'POST'){
  if(busy)return;
  if(method==='POST'&&sandboxAvailable!==true){setNotice(sandboxAvailable===null?'Checking sandbox status. No request was sent.':'Sandbox unavailable in this environment. No request was sent.');return}
  setBusy(true);setNotice('');let code=0,reference='—';
  try{
   const response=await fetch('/api/v1/'+(method==='GET'?'status':'sandbox'),{method,cache:'no-store',...(method==='POST'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({service,network,phone})}:{})});
   code=response.status;
   const data=await response.json();
   reference=typeof data.reference==='string'?data.reference:'—';
   setResult(JSON.stringify(data,null,2));
  }catch{setResult('Connection failed. No transaction was made.')}
  finally{setLogs(x=>[{time:new Date().toLocaleTimeString(),method,code,reference},...x].slice(0,100));setBusy(false)}
 }
 const request=JSON.stringify({service,network,phone},null,2);
 const sampleBase=sandboxAvailable===true?base:'http://localhost:3000/api/v1';
 const sample="curl -X POST '"+sampleBase+"/sandbox' -H 'Content-Type: application/json' -d '"+JSON.stringify({service,network,phone})+"'";
 const stats=<div className="dv-stats">{[['API balance','Not enabled'],['Session requests',String(logs.length)],['Successful',String(ok)],['Failed',String(logs.length-ok)]].map(([title,value])=><div key={title}><small>{title}</small><strong>{value}</strong></div>)}</div>;
 const environmentLabel=sandboxAvailable===true?'Sandbox · No real charges':sandboxAvailable===false?'Sandbox disabled in this environment':'Checking sandbox status…';
 const sandboxDescription=sandboxAvailable===true?'Development sandbox is active. Requests are simulated and never charge or fulfill.':'Sandbox POST requests are disabled in this environment. Production returns 410; no charge or fulfillment occurs.';

 return <div className="dv-portal">
  <div className="dv-hero"><div><small>DEVELOPER WORKSPACE</small><h2>EL SAYYEED SUB API</h2><p>Build, integrate and test</p></div><img src="/sayyeed-icon.svg" alt="" width="50" height="50"/><span>{environmentLabel}</span></div>
  {tab==='Developer API'?<>
   {stats}
   <div className="dv-card"><h3>API Credentials</h3><p>Live credentials are not issued yet.</p><label>API key</label><div className="dv-code">Not issued</div><label>Secret key</label><div className="dv-code">Not issued</div><label>Current base URL</label><div className="dv-copy"><code>{base}</code><button onClick={()=>void copy(base)}>Copy</button></div><small>Custom domain: elsayyeedsub.com.ng (DNS verification pending)</small></div>
   <div className="dv-card dv-menu">{menus.map(([title,icon,description])=><button key={title} onClick={()=>{setTab(title);setNotice('')}}><span className="dv-icon"><I name={icon}/></span><span><strong>{title}</strong><small>{description}</small></span><b>›</b></button>)}</div>
   <button className="dv-secondary" onClick={()=>go('Profile')}>Back to profile</button>
  </>:<>
   <button className="dv-secondary" onClick={()=>{setTab('Developer API');setNotice('')}}>‹ Developer Dashboard</button>
   <div className="dv-card"><h3>{tab}</h3>
    {tab==='API Documentation'?<>
     <p>{sandboxAvailable===true?'Development sandbox is active for simulated requests only.':'Sandbox testing is disabled in this environment. Production sandbox requests return 410.'}</p>
     <div className="dv-endpoint"><b>GET</b><code>/api/v1/status</code></div><p>Returns API availability and environment.</p><div className="dv-endpoint"><b>GET</b><code>/api/v1/catalog</code></div><p>Returns the full EL SAYYEED SUB service directory: Internet &amp; Airtime, Bills, Education &amp; Travel, Wallet &amp; Payments, Cards &amp; Business Services, and other platform services. Each service is marked integration_required until its supplier and production transaction flow are verified.</p>
     <div className="dv-endpoint"><b>POST</b><code>/api/v1/sandbox</code></div>
     <p>Accepts data or airtime, MTN/AIRTEL/GLO/T2/VITEL, and test numbers 08000000000–08000000009. No wallet debit or fulfillment.</p>
     <small>Local development example only; it uses localhost when this environment blocks sandbox requests.</small><pre>{sample}</pre>
     <button className="dv-secondary" onClick={()=>void copy(sample)}>Copy cURL</button><button className="dv-primary" onClick={()=>setTab('Sandbox Testing')}>Open sandbox tester</button>
    </>:tab==='Sandbox Testing'?<>
     <p>{sandboxAvailable===true?'Use dummy numbers only. Requests are simulated.':'Sandbox POST is unavailable here. The tester will not send a request.'}</p>
     <label>Service<select value={service} onChange={e=>setService(e.target.value)}><option value="data">Data</option><option value="airtime">Airtime</option></select></label>
     <label>Network<select value={network} onChange={e=>setNetwork(e.target.value)}>{['MTN','AIRTEL','GLO','T2','VITEL'].map(name=><option key={name}>{name}</option>)}</select></label>
     <label>Sandbox phone<input value={phone} onChange={e=>setPhone(e.target.value)} maxLength={11} inputMode="numeric"/></label>
     <pre>{request}</pre>
     <button className="dv-primary" disabled={busy||sandboxAvailable!==true||!/^0800000000[0-9]$/.test(phone)} onClick={()=>void test('POST')}>{busy?'Testing…':sandboxAvailable===null?'Checking sandbox…':sandboxAvailable?'Run sandbox test':'Sandbox unavailable'}</button>
     <button className="dv-secondary" disabled={busy} onClick={()=>void test('GET')}>Check API status</button>
     {result&&<><label>Response</label><pre role="status">{result}</pre><button className="dv-secondary" onClick={()=>void copy(result)}>Copy response</button></>}
    </>:tab==='API Analytics'?<><p>Current portal session only; not production usage.</p>{stats}</>:tab==='Request Logs'?<><p>Current portal session only. Maximum 100 recent requests.</p>{logs.length===0?<p>No requests yet.</p>:logs.map((entry,index)=><div className="dv-log" key={index}><strong>{entry.method} · {entry.code||'Network error'}</strong><small>{entry.time} · {entry.reference}</small></div>)}</>:<><p>{tab==='API Keys'?'Secure key issuance and revocation require a production credential store.':tab==='Webhooks'?'Signed event delivery requires a persistent endpoint registry and retry worker.':tab==='IP Whitelist'?'IP rules require server-side enforcement before activation.':'Live pricing requires a verified provider catalog and approved margins.'}</p><button className="dv-primary" disabled>Production setup required</button></>}
   </div>
  </>}
  {notice&&<small className="dv-notice" role="status">{notice}</small>}
 </div>;
}
