'use client';

import {useEffect,useState} from 'react';
import './brand-splash.css';

export default function BrandSplash(){
  const [visible,setVisible]=useState(true);
  useEffect(()=>{
    const started=window.setTimeout(()=>setVisible(false),950);
    return ()=>window.clearTimeout(started);
  },[]);
  if(!visible)return null;
  return <div className="brand-splash" role="status" aria-label="Loading EL SAYYEED SUB">
    <div className="brand-splash-inner">
      <img className="brand-splash-logo" src="/sayyeed-icon.svg" alt="EL SAYYEED SUB" />
      <div className="brand-splash-name">EL SAYYEED SUB</div>
      <div className="brand-splash-caption">Smart digital services</div>
      <div className="brand-splash-track"><span /></div>
    </div>
  </div>;
}
