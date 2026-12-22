'use client';
import {useEffect,useState} from 'react';
import {type Banner,type BannerPlacement,bannerLive} from '../lib/banners';
import {supabase} from './account';
import './promo-banner.css';
export default function PromoBanner({placement,navigate}:{placement:BannerPlacement;navigate:(page:string)=>void}){
 const [items,setItems]=useState<Banner[]>(()=>{if(typeof window==='undefined')return [];try{const raw=sessionStorage.getItem('sy_banner_'+placement);return raw?JSON.parse(raw):[]}catch{return []}}),[index,setIndex]=useState(0),[paused,setPaused]=useState(false);
 useEffect(()=>{let active=true;const load=async()=>{try{const r=await fetch('/api/banners?placement='+placement,{cache:'no-cache'});if(r.ok){const x=await r.json();const list=x.items||[];if(active)setItems(list);try{sessionStorage.setItem('sy_banner_'+placement,JSON.stringify(list))}catch{}}}catch{}};void load();let client:ReturnType<typeof supabase>|null=null;let channel:ReturnType<ReturnType<typeof supabase>['channel']>|null=null;try{client=supabase();channel=client.channel('promo-banner-'+placement).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sayyeed_live_versions',filter:'topic=eq.banners'},()=>{void load()}).subscribe()}catch{}const onFocus=()=>{void load()};const onVis=()=>{if(document.visibilityState==='visible')void load()};window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onVis);const id=setInterval(()=>{if(document.visibilityState==='visible')void load()},60000);return ()=>{active=false;clearInterval(id);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onVis);if(client&&channel)void client.removeChannel(channel)}},[placement]);
 const live=items.filter(b=>bannerLive(b)),length=live.length;
 useEffect(()=>{if(length<2||paused||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const id=setInterval(()=>setIndex(i=>(i+1)%length),6000);return ()=>clearInterval(id)},[length,paused]);
 if(!length)return null;
 const b=live[index%length];
 const body=b.image_data?<img src={b.image_data} alt={b.title} className="promo-image"/>:<div className="promo-copy"><strong>{b.title}</strong>{b.subtitle&&<small>{b.subtitle}</small>}{b.target&&<span className="promo-arrow" aria-hidden="true">→</span>}</div>;
 return <div className={'managed-promo promo-'+placement} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)} aria-label="Promotions">{b.target?<button type="button" className="promo-slide" onClick={()=>navigate(b.target)} aria-label={b.title+' — '+b.target}>{body}</button>:<div className="promo-slide">{body}</div>}{length>1&&<div className="promo-dots">{live.map((item,i)=><button type="button" key={item.slot} aria-label={'Promotion '+(i+1)} aria-pressed={i===index%length} onClick={()=>setIndex(i)}/>)}</div>}</div>
}
