'use client';
import {useState,useEffect} from 'react';
import {supabase} from './account';
export default function NombaFunding(){
 const [busy,setBusy]=useState(true);
 const [missing,setMissing]=useState(false);
 useEffect(()=>{const controller=new AbortController();void load(false,controller.signal);return ()=>controller.abort()},[]);
 const [message,setMessage]=useState('');
 const [account,setAccount]=useState<{bank:string,name:string,number:string,pilot:boolean}>();
 async function load(create:boolean,signal?:AbortSignal){
 setBusy(true);setMissing(false);setMessage('');setAccount(undefined);
 try{
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error();
 const res=await fetch('/api/nomba/funding',{signal,method:create?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token}});
 if(signal?.aborted)return;
 if(res.status===403){setMessage('Live bank accounts are currently limited to the test operator.');return}
 if(res.status===401){setMessage('Sign in again to view your bank account.');return}
 const result=await res.json();
 if(!res.ok){
 const reasons:Record<string,string>={authentication:'Could not connect to Nomba live.',lookup:'Account request pending verification. Check again later.',creation:'Account creation was not confirmed. Check again before retrying.',verification:'Account details could not be verified.',storage:'Could not confirm the saved account.',session:'Sign in again.'};
 const status=result.providerStatus;
 const detail=status===403?'Nomba denied virtual account access.':status===401?'Nomba rejected the account credentials.':status===429?'Too many requests. Please wait before retrying.':reasons[result.stage];
 setMessage((detail||'Bank funding unavailable.')+(status?' ('+result.stage+' '+status+')':'')+' Do not transfer money.');return
 }
 if(signal?.aborted)return;
 if(result.missing){setMissing(true);setMessage('No account is linked yet. Select Create to request a real bank account. Do not send money during testing.');return}
 setAccount(result);
 }catch{if(!signal?.aborted)setMessage('Bank funding is unavailable. Please do not transfer money.')}
 finally{if(!signal?.aborted)setBusy(false)}
 }
 return <section id="bank-funding" className="sdwalletgroup"><h2>Personal bank account · Nomba</h2>
 {!account&&<button className="outline" disabled={busy} onClick={()=>void load(missing)}>{busy?'Checking with Nomba…':missing?'Create my live Nomba account':'Check again'}</button>}
 {account&&<div className="panel">
 {account.pilot&&<p>Operator test only. Live account. Do not share or send money until verification is complete.</p>}
 <p>{account.bank}</p><strong>{account.number}</strong><p>{account.name}</p>
 {!account.pilot&&<button className="outline" onClick={async()=>{try{await navigator.clipboard.writeText(account.number);setMessage('Account number copied.')}catch{setMessage('Select the number to copy it.')}}}>Copy account number</button>}
 <p>Refresh your wallet after the bank confirms payment.</p></div>}
 <p role="status">{message}</p></section>
}
