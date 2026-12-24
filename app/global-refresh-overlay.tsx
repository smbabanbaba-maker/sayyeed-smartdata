'use client';

import { useEffect, useState } from 'react';
import OrbitLoader from './orbit-loader';

export default function GlobalRefreshOverlay(){
  const [active,setActive]=useState(false);
  useEffect(()=>{
    const start=()=>setActive(true);
    const finish=()=>setActive(false);
    window.addEventListener('sayyeed:refresh-start',start);
    window.addEventListener('sayyeed:refresh-finish',finish);
    return()=>{
      window.removeEventListener('sayyeed:refresh-start',start);
      window.removeEventListener('sayyeed:refresh-finish',finish);
    };
  },[]);
  return active?<OrbitLoader detail="Please wait a moment…" />:null;
}
