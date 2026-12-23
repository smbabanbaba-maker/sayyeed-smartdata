'use client';
import Checkout from './checkout';
import {TRANSACTION_PIN_LENGTH} from '../lib/transaction-pin';
import {useState,useEffect,type FormEvent} from 'react';
import type {User} from '@supabase/supabase-js';
import {supabase} from './account';

type Props={user:User;dark:boolean;hidden:boolean;setDark:(v:boolean)=>void;setHidden:(v:boolean)=>void;go:(v:string)=>void;operator?:boolean;signOut:()=>Promise<void>};
const iconPaths:Record<string,string> = {
 user:'M20 21a8 8 0 0 0-16 0 M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
 shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z M9 12l2 2 4-4',
 mail:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M22 7l-10 7L2 7',
 lock:'M5 11h14v10H5z M8 11V7a4 4 0 1 1 8 0v4 M12 15v2',
 keypad:'M5 3h.01 M12 3h.01 M19 3h.01 M5 10h.01 M12 10h.01 M19 10h.01 M5 17h.01 M12 17h.01 M19 17h.01',
 fingerprint:'M12 11a2 2 0 0 0-2 2c0 3-1 5-2 7 M14 13c0 5-1 7-2 9 M8 8a6 6 0 0 1 10 4c0 4-.5 7-2 10 M5 12a7 7 0 0 1 14 0 M3 14c0 3-.5 5-1 7 M12 5a9 9 0 0 1 9 9',
 palette:'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-3h1a4 4 0 0 0 4-4c0-4-4-7-8-7Z M7.5 10h.01 M11 7h.01 M16 9h.01',
 eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
 chart:'M3 3v18h18 M8 16v-4 M13 16V7 M18 16v-7',
 trend:'M3 17 9 11l4 4 8-9 M15 6h6v6',
 receipt:'M4 3h16v18l-3-2-3 2-2-2-3 2-2-2-3 2V3Z M8 8h8 M8 12h8 M8 16h5',
 headset:'M3 14v-3a9 9 0 0 1 18 0v3 M3 13h4v7H5a2 2 0 0 1-2-2z M21 13h-4v7h2a2 2 0 0 0 2-2z',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 11v6 M12 7h.01',
 refresh:'M20 7v5h-5 M4 17v-5h5 M5.6 9A7 7 0 0 1 18 6l2 6 M4 12l2 6a7 7 0 0 0 12.4-3',
 logout:'M10 17l5-5-5-5 M15 12H3 M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6'
};
const tones:Record<string,string>={blue:'blue',green:'green',purple:'purple',red:'red',cyan:'cyan',amber:'amber'};
function SettingIcon({name,tone}:{name:string;tone:string}){return <span className={'sd-setting-icon sd-icon-'+tone} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]||iconPaths.info}/></svg></span>}
export default function SettingsPanel({user,dark,hidden,setDark,setHidden,go,signOut,operator}:Props){
 const [pinOpen,togglePin]=useState(false);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[passwordOpen,setPasswordOpen]=useState(false);
 async function changePassword(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget);const current=String(f.get('current')||''),next=String(f.get('next')||'');if(next.length<6||next!==String(f.get('confirm'))||next===current){setMessage('Choose a different password of at least 6 characters and confirm it.');return;}if(!user.email){setMessage('Email authentication is unavailable.');return;}setBusy(true);setMessage('');try{const a=await supabase().auth.signInWithPassword({email:user.email,password:current});if(a.error)throw a.error;const b=await supabase().auth.updateUser({password:next});if(b.error)throw b.error;setPasswordOpen(false);setMessage('Password changed successfully.');}catch{setMessage('Unable to change password. Check your current password or account security requirements.');}finally{setBusy(false);}}
 const [passkeys,setPasskeys]=useState<{id:string;friendly_name?:string|null}[]>([]),[passkeyOpen,setPasskeyOpen]=useState(false);
 async function managePasskeys(){if(busy)return;setBusy(true);setMessage('');try{const {data,error}=await supabase().auth.passkey.list();if(error)throw error;setPasskeys(data||[]);setPasskeyOpen(true);}catch{setMessage('Passkeys unavailable. Check project authentication settings.');}finally{setBusy(false)}}
 async function addPasskey(){if(busy)return;if(!window.isSecureContext||!window.PublicKeyCredential){setMessage('Use Chrome or Safari over HTTPS.');return;}setBusy(true);setMessage('');try{const {error}=await supabase().auth.registerPasskey();if(error)throw error;const list=await supabase().auth.passkey.list();if(!list.error)setPasskeys(list.data||[]);setMessage('Passkey registered. You can now sign in using your device security.');}catch{setMessage('Registration failed or cancelled. Check passkey settings and device support.');}finally{setBusy(false)}}
 async function removePasskey(id:string){if(busy||!window.confirm('Remove this passkey from your account?'))return;setBusy(true);try{const {error}=await supabase().auth.passkey.delete({passkeyId:id});if(error)throw error;setPasskeys(v=>v.filter(p=>p.id!==id));setMessage('Passkey removed.');}catch{setMessage('Unable to remove passkey.');}finally{setBusy(false)}}
 const row=(title:string,desc:string,symbol:string,tone:string,action?:()=>void)=><button key={title} type="button" className="sd-setting-row" data-tone={tone} disabled={!action} onClick={action}><SettingIcon name={symbol} tone={tones[tone]||'blue'}/><span className="sd-setting-copy"><strong>{title}</strong><small>{desc}</small></span><b className="sd-setting-arrow" aria-hidden="true">›</b></button>;
 const displayName=String(user.user_metadata?.full_name||user.user_metadata?.name||user.email||'My Profile');
 const avatar=typeof user.user_metadata?.avatar_url==='string'?user.user_metadata.avatar_url:typeof user.user_metadata?.picture==='string'?user.user_metadata.picture:'';
 return <section className="sd-settings">
 <div className="sd-settings-hero"><div className="sd-profile-avatar">{avatar?<img src={avatar} alt="Profile"/>:<SettingIcon name="user" tone="blue"/>}</div><div className="sd-profile-identity"><span>MY ACCOUNT</span><h2>{displayName}</h2><p>{user.email||'EL SAYYEED SUB account'}</p><small className="sd-profile-status"><i/> Account profile</small></div><span className="sd-profile-chevron" aria-hidden="true">›</span></div>
 <div className="sd-profile-groups">
 <section className="sd-profile-group"><h3 className="sd-profile-group-heading">Account</h3><div className="sd-setting-group">{row('Personal information','Update your profile details','user','blue',()=>go('Personal information'))}{row('Account limits','Set your account limits','shield','green',()=>go('Account limits'))}{row('Email verification',user.email_confirmed_at?'Your email is verified':'Verify your email address','mail','purple',()=>go('Security'))}</div></section>
 <section className="sd-profile-group"><h3 className="sd-profile-group-heading">Security</h3><div className="sd-setting-group">{row('Change password','Update your password','lock','amber',()=>{setPasswordOpen(v=>!v);setMessage('')})}{passwordOpen&&<form className="sd-setting-form" onSubmit={changePassword}><label>Current password<input name="current" type="password" autoComplete="current-password" required/></label><label>New password<input name="next" type="password" minLength={6} autoComplete="new-password" required/></label><label>Confirm new password<input name="confirm" type="password" minLength={6} autoComplete="new-password" required/></label><button className="primary" disabled={busy}>{busy?'Saving…':'Update password'}</button></form>}{row('Transaction PIN','Set or change your '+TRANSACTION_PIN_LENGTH+'-digit PIN','keypad','cyan',()=>togglePin(!pinOpen))}{pinOpen&&<Checkout/>}{row('Biometric authentication','Enable fingerprint or device passkey','fingerprint','red',()=>{void managePasskeys()})}{passkeyOpen&&<div className="sd-setting-form"><p>Register your device passkey. Your fingerprint stays on your device.</p><button type="button" className="primary" disabled={busy} onClick={addPasskey}>Add fingerprint / passkey</button>{passkeys.map(p=><div key={p.id}><span>{p.friendly_name||'Registered passkey'}</span><button type="button" className="outline" disabled={busy} onClick={()=>void removePasskey(p.id)}>Remove</button></div>)}</div>}</div></section>
 <section className="sd-profile-group"><h3 className="sd-profile-group-heading">Preferences</h3><div className="sd-setting-group">{row('Appearance',dark?'Dark preference selected':'Light preference selected','palette','purple',()=>setDark(!dark))}{row('Balance privacy',hidden?'Balance hidden':'Balance visible','eye','green',()=>setHidden(!hidden))}{row('Monthly budget','Manage your monthly budget','chart','blue',()=>go('Transactions'))}{row('Analytics preferences','Manage your analytics settings','trend','green',()=>go('Transactions'))}{row('Digital receipts','Manage your receipts','receipt','purple',()=>go('Transactions'))}</div></section>
 <section className="sd-profile-group"><h3 className="sd-profile-group-heading">Support</h3><div className="sd-setting-group">{row('Help center','Get help and FAQs','headset','cyan',()=>go('Support'))}{row('About EL SAYYEED SUB','App version and company information','info','amber',()=>setMessage('EL SAYYEED SUB · Digital services and wallet activity · Nigeria'))}</div></section>
 <section className="sd-profile-group"><h3 className="sd-profile-group-heading">More</h3><div className="sd-setting-group">{row('Refresh app','Get the latest version','refresh','green',()=>location.reload())}{operator&&row('Service management','Business overview & service checks','chart','blue',()=>go('Service management'))}{row('Log out','Sign out of this account','logout','red',()=>{void signOut().catch(()=>setMessage('Unable to sign out. Try again.'))})}</div></section>
 </div>
 <p role="status" className="sd-setting-message">{message}</p><footer>EL SAYYEED SUB · Nigeria · <a href="https://elsayyeedsub.com.ng">elsayyeedsub.com.ng</a></footer></section>;
}
