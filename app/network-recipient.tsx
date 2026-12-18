'use client';
import {useEffect,useRef,useState} from 'react';
import {detectCarrier,normalizePhone,validNigerianPhone} from '../lib/phone-network';
import './network-recipient.css';
export const dataNetworks=[{name:'MTN',domain:'mtn.ng',logo:'https://res.cloudinary.com/dzvqoypcs/image/upload/v1732830456/Backend%20Images/New-mtn-logo_2_bvhptv.png',color:'#ffcb05'},{name:'Airtel',domain:'airtel.com.ng',logo:'https://res.cloudinary.com/dzvqoypcs/image/upload/v1732830504/Backend%20Images/airtel-logo-vector-free-11574192407sbukglczfn_2_losc4g.png',color:'#ed1c24'},{name:'Glo',domain:'gloworld.com',logo:'https://res.cloudinary.com/dzvqoypcs/image/upload/v1732830463/Backend%20Images/40dd9197247519_1_mcvlhr.png',color:'#009b3e'},{name:'9mobile',domain:'t2mobile.com.ng',logo:'https://www.google.com/s2/favicons?domain=t2mobile.com.ng&sz=128',color:'#ff5c05'},{name:'Vitel',domain:'vitelwireless.com',logo:'https://www.vitelwireless.com/favicon.ico',color:'#ffffff'}];

type PickerProps={network:string;onChange:(network:string)=>void;allowed?:string[]};
type ContactApi={select:(fields:string[],options:{multiple:boolean})=>Promise<{tel?:string[]}[]>};
const nameOf=(name:string)=>name==='9mobile'?'T2 Mobile':name;
function Glyph({type}:{type:'chevron'|'contact'|'clock'|'phone'|'wifi'|'check'}){
 const paths={chevron:'m6 9 6 6 6-6',contact:'M4 21v-3a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3 M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8',clock:'M12 7v5l3 2 M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20',phone:'M7 3h10v18H7z M11 17h2',wifi:'M2 8a16 16 0 0 1 20 0 M5 12a11 11 0 0 1 14 0 M8 16a6 6 0 0 1 8 0 M12 20h.01',check:'m5 12 4 4L19 6'};
 return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[type]}/></svg>
}
function Logo({name}:{name:string}){
 const n=dataNetworks.find(n=>n.name===name);
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[name]);
 return <span className="nr-logo" style={n?{background:n.color}:undefined}>{n&&!failed?<img src={n.logo} alt={nameOf(name)} onError={()=>setFailed(true)}/>:<span>{n?nameOf(name).slice(0,2):<Glyph type="phone"/>}</span>}</span>
}
function Options({network,onChange,allowed,close}:{close:()=>void}&PickerProps){
 return <div className="nr-options" role="group" aria-label="Available mobile networks">{dataNetworks.map(n=><button type="button" key={n.name} className={'nr-option'+(network===n.name?' nr-chosen':'')} aria-pressed={network===n.name} disabled={!!allowed&&!allowed.includes(n.name)} onClick={()=>{onChange(n.name);close()}}><Logo name={n.name}/><span className="nr-option-name">{nameOf(n.name)}{allowed&&!allowed.includes(n.name)&&<small>Unavailable</small>}</span><span className="nr-radio">{network===n.name&&<Glyph type="check"/>}</span></button>)}</div>
}
function useDismiss(ref:React.RefObject<HTMLDivElement|null>,close:()=>void){
 useEffect(()=>{function outside(e:PointerEvent){if(!ref.current?.contains(e.target as Node))close()}function escape(e:KeyboardEvent){if(e.key==='Escape')close()}document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[ref,close])
}
export function CarrierPicker(props:PickerProps){
 const [open,setOpen]=useState(false),ref=useRef<HTMLDivElement>(null);
 useDismiss(ref,()=>setOpen(false));
 return <div className="nr-picker" ref={ref}><button type="button" className="nr-network-trigger nr-full" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Logo name={props.network}/><span>{props.network?nameOf(props.network):'Choose network'}</span><Glyph type="chevron"/></button>{open&&<Options {...props} close={()=>setOpen(false)}/>}</div>
}
export function RecipientField({id,label='Phone number',placeholder='Enter phone number',scope,network,onChange,allowed,value,onValueChange}:{id:string;label?:string;placeholder?:string;scope:string;network?:string;onChange?:(name:string)=>void;allowed?:string[];value?:string;onValueChange?:(value:string)=>void}){
 const [local,setLocal]=useState(''),phone=value??local,[open,setOpen]=useState<'net'|'contacts'|null>(null),[recent,setRecent]=useState<string[]>([]),[message,setMessage]=useState(''),[canPick,setCanPick]=useState(false),[pickedNumbers,setPickedNumbers]=useState<string[]>([]);
 const ref=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),manual=useRef(false);
 const storageKey='sayyeed:recent-phone:'+scope;
 useDismiss(ref,()=>setOpen(null));
 useEffect(()=>{setCanPick(!!(navigator as unknown as {contacts?:ContactApi}).contacts?.select);try{const stored=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(stored))setRecent(stored.filter(x=>typeof x==='string'&&validNigerianPhone(x)).slice(0,8))}catch{}},[storageKey]);
 function remember(n:string){if(!validNigerianPhone(n))return;setRecent(prev=>{const next=[n,...prev.filter(p=>p!==n)].slice(0,8);try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}return next})}
 function update(raw:string,chosen=false){
  const next=normalizePhone(raw),guess=detectCarrier(next),oldGuess=detectCarrier(phone);if(!next)manual.current=false;
  if(chosen)manual.current=false;
  if(onChange&&(!manual.current||guess!==oldGuess)&&guess&&guess!==network){onChange(guess);manual.current=false}
  if(onChange&&!guess&&next.length===11&&!manual.current)onChange('');
  if(onValueChange)onValueChange(next);else setLocal(next);
  setMessage('');if(chosen){remember(next);setOpen(null)}
 }
 async function chooseContact(){
  const api=(navigator as unknown as {contacts?:ContactApi}).contacts;
  if(!api?.select){setMessage('Phone contacts are not available on this browser. Enter a number or use your recent numbers.');return}
  try{const entries=await api.select(['tel'],{multiple:false});const numbers=(entries[0]?.tel||[]).map(normalizePhone).filter(validNigerianPhone);if(numbers.length===1){update(numbers[0],true)}else if(numbers.length>1){setPickedNumbers([...new Set(numbers)]);setMessage('Choose the number to use.')}else if(entries.length)setMessage('No Nigerian mobile number found in this contact.')}
  catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setMessage('Could not open contacts. Enter the number manually or choose a recent number.')}
 }
 const inferred=detectCarrier(phone);
 const unavailable=!!allowed&&!!network&&!allowed.includes(network);
 return <div ref={ref} className="nr-recipient"><label htmlFor={id} className="nr-label">{label}</label><div className="nr-row">
 {onChange&&<button type="button" className="nr-network-trigger nr-compact" aria-label="Choose mobile network" aria-expanded={open==='net'} onClick={()=>setOpen(v=>v==='net'?null:'net')}><Logo name={network||''}/><Glyph type="chevron"/></button>}
 <input ref={input} id={id} type="tel" inputMode="tel" autoComplete="tel-national" required pattern="0[789][0-9]{9}" placeholder={placeholder} value={phone} aria-label={label} onChange={e=>update(e.target.value)} onBlur={()=>remember(phone)}/>
 <button type="button" className="nr-contact" aria-label="Choose phone contact or recent number" aria-expanded={open==='contacts'} onClick={()=>{setMessage('');setPickedNumbers([]);setOpen(v=>v==='contacts'?null:'contacts')}}><Glyph type="contact"/></button>
 </div>{onChange&&<div className="nr-hint">{unavailable?'Selected network is unavailable for this service.':network?(inferred===network&&!manual.current?nameOf(network)+' suggested from number · change if ported':nameOf(network)+' selected'):phone.length>=4?'Choose the correct network':'Network is detected as you type'}</div>}
 {open==='net'&&onChange&&<Options network={network||''} allowed={allowed} onChange={n=>{manual.current=true;onChange(n)}} close={()=>setOpen(null)}/>}
 {open==='contacts'&&<div className="nr-options nr-contacts"><button className="nr-option" type="button" onClick={chooseContact}><span className="nr-contact-mark"><Glyph type="contact"/></span><span className="nr-option-name">Choose from contacts<small>{canPick?'Select a phone number':'May not be supported on this device'}</small></span><Glyph type="chevron"/></button>{message&&<p className="nr-message" role="status">{message}</p>}{pickedNumbers.map(n=><button type="button" key={n} className="nr-option" onClick={()=>{setPickedNumbers([]);update(n,true)}}><Logo name={detectCarrier(n)||''}/><span className="nr-option-name">{n}</span></button>)}<div className="nr-recent-title"><strong>Recent numbers</strong>{recent.length>0&&<button type="button" onClick={()=>{setRecent([]);try{localStorage.removeItem(storageKey)}catch{}}}>Clear</button>}</div>{recent.length?recent.map(n=><button type="button" key={n} className="nr-option" onClick={()=>update(n,true)}><Logo name={detectCarrier(n)||''}/><span className="nr-option-name">{n}</span><Glyph type="clock"/></button>):<p className="nr-message">Your recent valid numbers will appear here.</p>}</div>}
 </div>
}
const offers=[{title:'Stay connected',description:'Find a data plan that suits your needs.'},{title:'Top up in seconds',description:'Choose a network and review your payment.'}];
export function ServiceBanner({airtime=false}:{airtime?:boolean}){
 const [index,setIndex]=useState(airtime?1:0),[paused,setPaused]=useState(false);
 useEffect(()=>{if(paused||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=setInterval(()=>setIndex(i=>(i+1)%offers.length),8000);return()=>clearInterval(timer)},[paused]);
 const item=offers[index];
 return <div className="nr-banner" onPointerEnter={()=>setPaused(true)} onPointerLeave={()=>setPaused(false)}><div><strong>{item.title}</strong><small>{item.description}</small><div className="nr-banner-pages">{offers.map((o,i)=><button key={o.title} type="button" aria-pressed={i===index} aria-label={o.title} onClick={()=>{setIndex(i);setPaused(true)}}/>)}</div></div><span className="nr-banner-icon"><Glyph type={index?'phone':'wifi'}/></span></div>
}
