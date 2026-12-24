'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import './splash-screen.css';

const stars = [
  [7, -12, 0, 2.8], [17, -25, .7, 3.5], [28, -9, 1.2, 2.4],
  [39, -18, .3, 3.1], [51, -8, 1.5, 2.6], [63, -22, .5, 3.8],
  [74, -10, 1.1, 2.9], [86, -28, .2, 3.4], [94, -15, 1.8, 2.7],
  [12, -35, 2.1, 3.6], [33, -31, 1.7, 2.5], [58, -29, 2.4, 3.2],
  [80, -36, 1.4, 2.8], [45, -40, .9, 3.7], [22, -42, 2.7, 3.1],
];

export default function SplashScreen({onDone}:{onDone:()=>void}) {
  const [mounted,setMounted]=useState(false);
  useEffect(() => {
    setMounted(true);
    const timer = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  if(!mounted)return null;
  return createPortal(<div className="sy-launch-screen" role="status" aria-label="EL SAYYEED SUB is starting">
    <div className="sy-launch-stars" aria-hidden="true">
      {stars.map(([left,top,delay,duration],i)=><i key={i} style={{left:left+'%',top:top+'px',animationDelay:delay+'s',animationDuration:duration+'s'}}/>)}
    </div>
    <div className="sy-launch-glow sy-launch-glow-a"/>
    <div className="sy-launch-glow sy-launch-glow-b"/>
    <div className="sy-launch-content">
      <div className="sy-launch-emblem">
        <span className="sy-launch-orbit sy-launch-orbit-one"/>
        <span className="sy-launch-orbit sy-launch-orbit-two"/>
        <img src="/sayyeed-icon.svg" alt="EL SAYYEED SUB logo"/>
        <i className="sy-launch-flare"/>
      </div>
      <div className="sy-launch-name">EL SAYYEED SUB</div>
      <div className="sy-launch-tagline">Your Trusted VTU Platform</div>
      <div className="sy-launch-services">
        <span><b>▥</b>Data</span><span><b>⌕</b>Airtime</span><span><b>ϟ</b>Electricity</span><span><b>▣</b>Cable TV</span><span><b>✣</b>More</span>
      </div>
      <div className="sy-launch-loading"><i/><i/><i/></div>
      <div className="sy-launch-loading-label">Preparing your experience…</div>
    </div>
    <div className="sy-launch-waves" aria-hidden="true"><i/><i/><i/></div>
  </div>,document.body);
}
