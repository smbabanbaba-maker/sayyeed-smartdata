'use client';
import './assistant.css';
import {useState} from 'react';
import {supabase} from './account';
export default function Assistant({go,userId}:{go:(v:string)=>void;userId:string}){
 const [auto,setAuto]=useState(false),[lang,setLang]=useState('Hausa');
 const [message,setMessage]=useState(''),[chat,setChat]=useState<{role:string;text:string}[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [network,setNetwork]=useState('MTN'),[phone,setPhone]=useState(''),[size,setSize]=useState('1GB'),[frequency,setFrequency]=useState('weekly'),[budget,setBudget]=useState('2000');
 async function send(){
  if(busy||!message.trim())return;
  const m=message.trim();
  setBusy(true);
  try{
   const {data}=await supabase().auth.getSession();
   const token=data.session?.access_token;
   if(!token)throw Error('Sign in again');
   const res=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({message:(lang==='Hausa'?'Reply in Hausa: ':'Reply in English: ')+m})});
   const result=await res.json().catch(()=>({}));
   if(!res.ok)throw Error(typeof result.error==='string'?result.error:'Assistant is unavailable. Try again.');
   if(typeof result.answer!=='string'||!result.answer.trim())throw Error('No answer was returned. Try again.');
   setChat(x=>[...x,{role:'You',text:m},{role:'EL SAYYEED AI',text:result.answer}]);
   setMessage(current=>current.trim()===m?'':current);
  }catch(error){
   setChat(x=>[...x,{role:'Service status',text:error instanceof Error?error.message:'Unable to connect. Try again.'}]);
  }finally{setBusy(false)}
 }

 const ha=lang==='Hausa';
 const cards=[['Data','wifi','Find data plans','Nemo data mai arha'],['Wallet','wallet','Check wallet','Duba ma’auni'],['Transactions','receipt','Find receipts','Nemo rasiti'],['Support','support','Customer support','Taimako kai tsaye'],['Electricity','zap','Pay bills','Biyan wuta da TV'],['Airtime','phone','Buy airtime','Sayi katin caji']];
 function save(){try{localStorage.setItem('sayyeed:auto-draft:'+userId,JSON.stringify({network,phone,size,frequency,budget,enabled:false}));setNotice('Draft saved on this device. No purchase scheduled.')}catch{setNotice('Unable to save draft')}}
 function restore(){try{const d=JSON.parse(localStorage.getItem('sayyeed:auto-draft:'+userId)||'null');if(!d){setNotice('No saved draft');return}setNetwork(d.network);setPhone(d.phone);setSize(d.size);setFrequency(d.frequency);setBudget(d.budget);setNotice('Draft restored')}catch{setNotice('Unable to restore draft')}}
 return <div className="sy-ai">
 {auto?<div className="sy-auto">
 <button className="sy-back" onClick={()=>setAuto(false)}>‹ EL SAYYEED AI</button>
 <div className="sy-auto-title"><div className="sy-calendar"><AIIcon name="calendar"/><AIIcon name="wifi"/></div><h2>Smart Auto Recharge</h2><p>{ha?'Sayi data bisa tsarin da ka saita.':'Recharge on your own schedule.'}</p></div>
 <div className="sy-toggle"><AIIcon name="repeat"/><div><strong>Automatic Data Purchase</strong><small>Activation pending</small></div><button type="button" disabled role="switch" aria-checked={false} aria-label="Automatic purchase unavailable" className="sy-switch"/></div>
 <form onSubmit={e=>{e.preventDefault();save()}} className="sy-fields">
 <label>Network ({ha?'Zaɓi':'Select'})</label><div className="sy-networks">{['MTN','Airtel','Glo','T2'].map(n=><button type="button" key={n} aria-pressed={network===n} className={network===n?'selected':''} onClick={()=>setNetwork(n)}><span className={'sy-net sy-'+n.toLowerCase()}>{n}</span>{network===n&&<b>✓</b>}</button>)}</div>
 <label htmlFor="sy-phone">Phone number</label><div className="sy-field"><AIIcon name="phone"/><input id="sy-phone" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9]/g,''))} type="tel" inputMode="numeric" placeholder="08012345678" pattern="0[0-9]{10}" maxLength={11} required/></div>
 <label htmlFor="sy-size">Preferred data size</label><div className="sy-field"><AIIcon name="layers"/><select id="sy-size" value={size} onChange={e=>setSize(e.target.value)}>{['500MB','1GB','2GB','5GB','10GB'].map(n=><option key={n}>{n}</option>)}</select></div>
 <label htmlFor="sy-freq">Recharge frequency</label><div className="sy-field"><AIIcon name="calendar"/><select id="sy-freq" value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="daily">Daily (kullum)</option><option value="weekly">Weekly (kowane mako)</option><option value="monthly">Monthly (kowane wata)</option></select></div>
 <label htmlFor="sy-budget">Monthly spending limit (NGN)</label><div className="sy-field"><AIIcon name="coins"/><input id="sy-budget" type="number" min="1" max="1000000" step="1" required value={budget} onChange={e=>setBudget(e.target.value)}/></div>
 <div className="sy-safe"><AIIcon name="shield"/><div><strong>{ha?'Kariyar kuɗi':'Spending protection'}</strong><small>{ha?'Ba a kunna sayen data ba tukuna. Babu kuɗin da za a cire.':'Automatic purchases are not enabled. No money will be debited.'}</small></div></div>
 <button className="sy-primary" type="button" disabled>Activate Auto Recharge — pending</button><div className="sy-draft"><button type="submit"><AIIcon name="save"/> Save draft</button><button type="button" onClick={restore}><AIIcon name="repeat"/> Restore draft</button></div><small role="status">{notice}</small>
 </form></div>:<>
 <div className="sy-hero"><div className="sy-hero-row"><Robot/><div><h2>EL SAYYEED AI <span>✦</span></h2><p>Your Smart Digital Assistant</p><div className="sy-langs">{['Hausa','English'].map(l=><button type="button" key={l} aria-pressed={lang===l} className={lang===l?'selected':''} onClick={()=>setLang(l)}>{l}</button>)}</div></div></div><div className="sy-greeting">{ha?'Assalamu alaikum! Ta yaya zan taimaka maka yau?':'Hello! How can I help you today?'}</div></div>
 <div className="sy-cards">{cards.map(([v,i,t,s])=><button key={v} onClick={()=>go(v)}><AIIcon name={i}/><strong>{t}</strong><small>{ha?s:({Data:'Compare available plans',Wallet:'View your balance',Transactions:'Transaction history',Support:'Get help',Electricity:'Electricity and TV',Airtime:'Mobile top-up'}[v])}</small></button>)}</div>
 <div className="sy-suggestions"><h3>✦ {ha?'Shawarwarin da aka fi tambaya':'Popular requests'}</h3><div>{(ha?['Sayi MTN 1GB','Duba balance','Rasitin saya','Biyan wuta']:['Buy MTN 1GB','Check balance','Find receipt','Pay electricity']).map(t=><button key={t} onClick={()=>setMessage(t)}>{t}</button>)}<button onClick={()=>setAuto(true)}><AIIcon name="repeat"/> {ha?'Saita Auto Recharge':'Set Auto Recharge'}</button></div></div>
 <div className="sy-chat" aria-live="polite">{chat.map((m,i)=><div className={m.role==='You'?'mine':''} key={i}><strong>{m.role}</strong><p>{m.text}</p></div>)}</div>
 <form className="sy-composer" onSubmit={e=>{e.preventDefault();void send()}}><AIIcon name="spark"/><input aria-label="Ask EL SAYYEED AI" value={message} onChange={e=>setMessage(e.target.value)} maxLength={950} placeholder={ha?'Rubuta tambaya...':'Ask a question...'}/><button aria-label="Send message" disabled={busy||!message.trim()}><AIIcon name="send"/></button></form>
 <div className="sy-security"><AIIcon name="shield"/><small>{ha?'Kada ka ba da PIN, OTP ko kalmar sirri. AI ba zai cire kuɗi ba.':'Never share PINs, OTPs or passwords. AI cannot debit your wallet.'}</small></div>
 <small className="sy-status">AI provider activation pending · Voice coming soon</small>
 </>}
 </div>
}
function AIIcon({name}:{name:string}){const paths:Record<string,string>={wifi:'M2 8a16 16 0 0 1 20 0 M5 12a11 11 0 0 1 14 0 M9 16a5 5 0 0 1 6 0 M12 20h.01',wallet:'M3 5h18v15H3z M21 10h-7v5h7',receipt:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8 M8 13h8',support:'M3 13v-2a9 9 0 0 1 18 0v2 M3 13h4v7H3z M17 13h4v7h-4z',zap:'m13 2-10 12h8l-1 8 11-12h-8z',phone:'M7 3h10v18H7z M10 17h4',repeat:'M20 7a8 8 0 0 0-14-2L3 8 M3 3v5h5 M4 17a8 8 0 0 0 14 2l3-3 M21 21v-5h-5',calendar:'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18 M8 15h3 M14 15h2',layers:'m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',coins:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0 M3 6v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0',shield:'m12 2 9 4v6q0 6-9 10-9-4-9-10V6z m-4 10 3 3 5-6',save:'M3 3h15l3 3v15H3z M7 3v6h10V3 M7 21v-8h10v8',spark:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z',send:'m3 3 19 9-19 9 4-9z M7 12h15'};return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]||paths.spark}/></svg>}
function Robot(){return <svg className="sy-robot" viewBox="0 0 150 170" aria-hidden="true"><defs><linearGradient id="syRobotBody" x2="1" y2="1"><stop stopColor="#fff"/><stop offset=".5" stopColor="#f5d9e4"/><stop offset="1" stopColor="#a85b79"/></linearGradient><linearGradient id="syRobotFace" x2="0" y2="1"><stop stopColor="#310016"/><stop offset="1" stopColor="#0d0007"/></linearGradient><radialGradient id="syRobotEye"><stop stopColor="#fff"/><stop offset=".45" stopColor="#ff9fbd"/><stop offset="1" stopColor="#ff004b"/></radialGradient></defs><ellipse cx="75" cy="155" rx="43" ry="8" fill="#320014" opacity=".45"/><path d="M39 112Q12 128 26 149M111 112q23 6 26-17" stroke="#e3b9ca" strokeWidth="15" strokeLinecap="round"/><circle cx="136" cy="91" r="10" fill="#fbe6ee"/><rect x="39" y="101" width="72" height="52" rx="25" fill="url(#syRobotBody)" stroke="#fbe5ec"/><circle cx="75" cy="126" r="15" fill="#a60036"/><path d="m66 119 20-4-5 8-10 2 11 4-15 9 3-7" fill="white"/><path d="M75 27V14" stroke="#eec0ce" strokeWidth="4"/><circle cx="75" cy="11" r="5" fill="#ff668c"/><rect x="8" y="50" width="19" height="35" rx="9" fill="#b50038" stroke="#ffcfdb" strokeWidth="3"/><rect x="123" y="50" width="19" height="35" rx="9" fill="#b50038" stroke="#ffcfdb" strokeWidth="3"/><rect x="19" y="27" width="112" height="79" rx="36" fill="url(#syRobotBody)" stroke="#fff" strokeWidth="2"/><rect x="30" y="40" width="90" height="54" rx="25" fill="url(#syRobotFace)" stroke="#a60036" strokeWidth="2"/><circle cx="55" cy="64" r="9" fill="url(#syRobotEye)"/><circle cx="95" cy="64" r="9" fill="url(#syRobotEye)"/><path d="M66 79q9 9 18 0" fill="none" stroke="#ff719d" strokeWidth="3" strokeLinecap="round"/></svg>}
