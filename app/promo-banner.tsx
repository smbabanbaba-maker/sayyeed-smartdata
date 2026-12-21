'use client';
import {useEffect,useState} from 'react';
import {type Banner,type BannerPlacement,bannerLive} from '../lib/banners';
import './promo-banner.css';
export default function PromoBanner({placement,navigate}:{placement:BannerPlacement;navigate:(page:string)=>void}){
 const [items,setItems]=useState<Banner[]>([]),[index,setIndex]=useState(0),[paused,setPaused]=useState(false);
 useEffect(()=>{let active=true;const load=async()=>{try{const r=await fetch('/api/banners?placement='+placement,{cache:'no-store'});if(r.ok){const x=await r.json();if(active)setItems(x.items||[])}}catch{}};void load();const id=setInterval(()=>{if(document.visibilityState==='visible')void load()},30000);return ()=>{active=false;clearInterval(id)}},[placement]);
 const live=items.filter(b=>bannerLive(b)),length=live.length;
 useEffect(()=>{if(length<2||paused||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const id=setInterval(()=>setIndex(i=>(i+1)%length),6000);return ()=>clearInterval(id)},[length,paused]);
 if(!length)return null;
 const b=live[index%length];
 const body=b.image_data?<img src={b.image_data} alt={b.title} className="promo-image"/>:<div className="promo-copy"><strong>{b.title}</strong>{b.subtitle&&<small>{b.subtitle}</small>}{b.target&&<span className="promo-arrow" aria-hidden="true">→</span>}</div>;
 return <div className={'managed-promo promo-'+placement} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)} aria-label="Promotions">{b.target?<button type="button" className="promo-slide" onClick={()=>navigate(b.target)} aria-label={b.title+' — '+b.target}>{body}</button>:<div className="promo-slide">{body}</div>}{length>1&&<div className="promo-dots">{live.map((item,i)=><button type="button" key={item.slot} aria-label={'Promotion '+(i+1)} aria-pressed={i===index%length} onClick={()=>setIndex(i)}/>)}</div>}</div>
}
