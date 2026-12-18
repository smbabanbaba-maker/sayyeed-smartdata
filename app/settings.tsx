'use client';
import Checkout from './checkout';
import {TRANSACTION_PIN_LENGTH} from '../lib/transaction-pin';
import {useState,useEffect,type FormEvent} from 'react';
import type {User} from '@supabase/supabase-js';
import {supabase} from './account';
type Props={user:User;dark:boolean;hidden:boolean;setDark:(v:boolean)=>void;setHidden:(v:boolean)=>void;go:(v:string)=>void;signOut:()=>Promise<void>};
export default function SettingsPanel({user,dark,hidden,setDark,setHidden,go,signOut}:Props){
 const [pinOpen,togglePin]=useState(false);
 const [bilal,setBilal]=useState<{configured:boolean;liveConfigured:boolean;services:string[]}|null>(null);
 const [bilalResults,setBilalResults]=useState<Record<string,string>>({});
 const [bilalBusy,setBilalBusy]=useState(false);
 const [liveBusy,setLiveBusy]=useState(false);
 const [liveResults,setLiveResults]=useState<Record<string,string>>({});
 async function checkBilalLive(){
  if(liveBusy)return;
  setLiveBusy(true);setLiveResults({});
  try{
   const {data}=await supabase().auth.getSession();
   if(!data.session)return;
   const r=await fetch('/api/bilal-sandbox?check=live',{cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token}});
   const x=await r.json();
   if(!r.ok||!Array.isArray(x.catalogs))throw Error('Check unavailable');
   const labels:Record<string,string>={catalog_ready:'Live catalog ready',live_key_required:'Live key missing',search_required:'Flight search required',catalog_not_verified:'Catalog not verified',unavailable:'Unavailable'};
   setLiveResults(Object.fromEntries(x.catalogs.map((v:{service:string;state:string;count:number})=>[v.service,(labels[v.state]||'Unverified')+(v.state==='catalog_ready'?' ('+v.count+' offers)':'')])));
  }catch{setLiveResults({error:'Live check unavailable'})}finally{setLiveBusy(false)}
 }
 useEffect(()=>{let active=true;void (async()=>{try{
  const {data}=await supabase().auth.getSession();
  if(!data.session)return;
  const r=await fetch('/api/bilal-sandbox',{cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token}});
  if(r.ok&&active){const x=await r.json();if(Array.isArray(x.services))setBilal(x)}
 }catch{}})();return()=>{active=false}},[user.id]);
 async function testBilal(){
  if(!bilal?.configured||bilalBusy)return;
  setBilalBusy(true);setBilalResults({});
  try{
   const {data}=await supabase().auth.getSession();
   if(!data.session)return;
   for(const service of bilal.services){
    setBilalResults(v=>({...v,[service]:'Testing…'}));
    try{
     const r=await fetch('/api/bilal-sandbox',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({service,sandbox:true})});
     const x=await r.json();
     setBilalResults(v=>({...v,[service]:r.ok&&x.passed?'Sandbox passed'+(service==='airtimecash'?' (OTP only)':''):'Not verified'}));
    }catch{setBilalResults(v=>({...v,[service]:'Unavailable'}))}
   }
  }finally{setBilalBusy(false)}
 }
 const bilalNames:Record<string,string>={smile:'Smile',alpha:'Alpha',kirani:'Kirani',esim:'eSIM',giftcards:'Gift Cards',datacard:'Data Card',recharge:'Recharge PIN',exam:'Exam PIN',bulksms:'Bulk SMS',flights:'Flight Booking',airtimecash:'Airtime to Cash'};
 const [tosyStatus,setTosyStatus]=useState('Not checked');
 const [tosyBusy,setTosyBusy]=useState(false);
 async function checkTosy(){
  if(tosyBusy)return;
  setTosyBusy(true);setTosyStatus('Checking…');
  try{
   const {data}=await supabase().auth.getSession();
   if(!data.session){setTosyStatus('Sign in again');return}
   const response=await fetch('/api/tosy/status',{cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token}});
   if(response.status===403){setTosyStatus('Operator access required');return}
   if(!response.ok){setTosyStatus('Connection check unavailable');return}
   const result=await response.json();
   setTosyStatus(!result.configured?'API key not configured':result.authenticated?'Connected (read-only). Purchases are disabled.':'Unable to authenticate with Tosy'+(result.http?' · HTTP '+result.http:''));
  }catch{setTosyStatus('Connection check unavailable')}finally{setTosyBusy(false)}
 }
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[passwordOpen,setPasswordOpen]=useState(false);
 async function changePassword(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget);const current=String(f.get('current')||''),next=String(f.get('next')||'');if(next.length<6||next!==String(f.get('confirm'))||next===current){setMessage('Choose a different password of at least 6 characters and confirm it.');return;}if(!user.email){setMessage('Email authentication is unavailable.');return;}setBusy(true);setMessage('');try{const a=await supabase().auth.signInWithPassword({email:user.email,password:current});if(a.error)throw a.error;const b=await supabase().auth.updateUser({password:next});if(b.error)throw b.error;setPasswordOpen(false);setMessage('Password changed successfully.');}catch{setMessage('Unable to change password. Check your current password or account security requirements.');}finally{setBusy(false);}}
 const [passkeys,setPasskeys]=useState<{id:string;friendly_name?:string|null}[]>([]),[passkeyOpen,setPasskeyOpen]=useState(false);
 async function managePasskeys(){if(busy)return;setBusy(true);setMessage('');try{const {data,error}=await supabase().auth.passkey.list();if(error)throw error;setPasskeys(data||[]);setPasskeyOpen(true);}catch{setMessage('Passkeys unavailable. Check project authentication settings.');}finally{setBusy(false)}}
 async function addPasskey(){if(busy)return;if(!window.isSecureContext||!window.PublicKeyCredential){setMessage('Use Chrome or Safari over HTTPS.');return;}setBusy(true);setMessage('');try{const {error}=await supabase().auth.registerPasskey();if(error)throw error;const list=await supabase().auth.passkey.list();if(!list.error)setPasskeys(list.data||[]);setMessage('Passkey registered. You can now sign in using your device security.');}catch{setMessage('Registration failed or cancelled. Check passkey settings and device support.');}finally{setBusy(false)}}
 async function removePasskey(id:string){if(busy||!window.confirm('Remove this passkey from your account?'))return;setBusy(true);try{const {error}=await supabase().auth.passkey.delete({passkeyId:id});if(error)throw error;setPasskeys(v=>v.filter(p=>p.id!==id));setMessage('Passkey removed.');}catch{setMessage('Unable to remove passkey.');}finally{setBusy(false)}}
 const row=(title:string,desc:string,symbol:string,tone:string,action?:()=>void)=><button key={title} type="button" className="sd-setting-row" data-tone={tone} disabled={!action} onClick={action}><span className="sd-setting-icon" aria-hidden="true">{symbol}</span><span><strong>{title}</strong><small>{desc}</small></span><b>{action?'›':'Soon'}</b></button>;
 return <section className="sd-settings"><div className="sd-settings-hero"><div style={{display:"flex",alignItems:"center",gap:8}}><img src="/sayyeed-icon.svg" width={32} height={32} alt=""/><small>EL SAYYEED SUB</small></div><h2>Settings</h2><p>Manage your account and preferences</p><strong>{user.user_metadata.full_name||user.email}</strong></div>
 <h3>Account &amp; security</h3><div className="sd-setting-group">{row('Personal information','Name, phone and email','♙','blue',()=>go('Personal information'))}{row('Change password','Update your login password','⌑','red',()=>{setPasswordOpen(v=>!v);setMessage('')})}{passwordOpen&&<form className="sd-setting-form" onSubmit={changePassword}><label>Current password<input name="current" type="password" autoComplete="current-password" required/></label><label>New password<input name="next" type="password" minLength={6} autoComplete="new-password" required/></label><label>Confirm new password<input name="confirm" type="password" minLength={6} autoComplete="new-password" required/></label><button className="primary" disabled={busy}>{busy?'Saving…':'Update password'}</button></form>}{row('Email verification',user.email_confirmed_at?'Confirmed':'Pending','✓','green',()=>go('Security'))}{row('Transaction PIN','Set or change your '+TRANSACTION_PIN_LENGTH+'-digit PIN','•••','red',()=>togglePin(!pinOpen))}{pinOpen&&<Checkout/>}{row('Biometric authentication','Manage fingerprint and device passkeys','◎','purple',()=>{void managePasskeys()})}{passkeyOpen&&<div className="sd-setting-form"><p>Register your device passkey. Your fingerprint stays on your device.</p><button type="button" className="primary" disabled={busy} onClick={addPasskey}>Add fingerprint / passkey</button>{passkeys.map(p=><div key={p.id}><span>{p.friendly_name||'Registered passkey'}</span><button type="button" className="outline" disabled={busy} onClick={()=>void removePasskey(p.id)}>Remove</button></div>)}</div>}{row('Two-factor authentication','Not configured','◇','green')}{row('Manage devices','Session management not connected','▣','blue')}</div>
 <h3>App preferences</h3><div className="sd-setting-group">{row('Appearance',dark?'Dark preference selected':'Light preference selected','◐','purple',()=>setDark(!dark))}{row('Balance privacy',hidden?'Balance hidden':'Balance visible','◉','red',()=>setHidden(!hidden))}{row('Language','English · Hausa translation not available','文','blue')}{row('Notification preferences','Delivery integration required','♧','gold')}{row('Sound & vibration','Not connected','♪','green')}</div>
 <h3>Financial preferences</h3><div className="sd-setting-group">{row('Monthly budget','Manage in Financial Insights','₦','green',()=>go('Transactions'))}{row('Analytics preferences','Open Financial Insights','▥','purple',()=>go('Transactions'))}{row('Digital receipts','Download recorded wallet receipts','▤','blue',()=>go('Transactions'))}{row('Transaction alerts','Provider integration required','!','red')}</div>
 <h3>Provider diagnostics</h3><div className="sd-setting-group">{row('Tosy connection',tosyStatus,'✓','green',tosyBusy?undefined:()=>void checkTosy())}{bilal&&<div className="sd-setting-form"><strong>Bilal · 11 services</strong><p>{bilal.liveConfigured?'Live API key configured':'Live API key missing or test-only'}</p><button type="button" className="outline" disabled={liveBusy} onClick={()=>void checkBilalLive()}>{liveBusy?'Checking…':'Check live catalogs (no charge)'}</button>{liveResults.error&&<p role="status">{liveResults.error}</p>}{bilal.configured&&<><p>Optional sandbox checks do not charge any wallet.</p><button type="button" className="primary" disabled={bilalBusy} onClick={()=>void testBilal()}>{bilalBusy?'Testing…':'Run sandbox checks'}</button></>}{bilal.services.map(service=><p key={service}>{bilalNames[service]||service}: {liveResults[service]||'Live not checked'}{bilal.configured&&bilalResults[service]?' · '+bilalResults[service]:''}</p>)}<small>Fixture checks only; live checkout remains disabled until real pricing, delivery and settlement are verified.</small></div>}</div>
 <h3>Support &amp; information</h3><div className="sd-setting-group">{row('Help center','View support page','?','blue',()=>go('Support'))}{row('Contact support','Messaging not connected','✉','green')}{row('Terms & conditions','Official document required','▤','red')}{row('Privacy policy','Official document required','◇','purple')}{row('About EL SAYYEED SUB','Digital services and wallet activity','i','blue',()=>setMessage('EL SAYYEED SUB · Digital services and wallet activity · Nigeria'))}{row('Refresh app','Reload current version','↻','green',()=>location.reload())}</div>
 <h3>Account management</h3><div className="sd-setting-group">{row('Log out','Sign out of this account','↪','red',()=>{void signOut().catch(()=>setMessage('Unable to sign out. Try again.'))})}{row('Delete account','Secure deletion process not connected','×','red')}</div><p role="status" className="sd-setting-message">{message}</p><footer>EL SAYYEED SUB · Nigeria · <a href="https://elsayyeedsub.com.ng">elsayyeedsub.com.ng</a></footer></section>;
}
