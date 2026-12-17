// Production build diagnostic: no purchase, no balances, no personal data or secrets in logs.
if(process.env.VERCEL_ENV==='production'&&process.env.TOSY_API_KEY){
 const key=process.env.TOSY_API_KEY;
 const safeKeys=new Set(['id','Status','status','data','results','count','next','previous','balance','wallet_balance','user','username','plan','plan_amount','mobile_number','network','ident','api_response','error','message','amount','paid_amount','balance_before','balance_after']);
 const fields=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).filter(k=>safeKeys.has(k)):[];
 for(const [kind,path] of [['account','/api/user/'],['data-history','/api/data/']]){
  try{
   const res=await fetch('https://tosyconcept.com'+path,{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
   const body=await res.json().catch(()=>null);
   const rows=Array.isArray(body)?body:Array.isArray(body?.results)?body.results:Array.isArray(body?.data)?body.data:[];
   console.log('[tosy-check]',JSON.stringify({kind,http:res.status,fields:fields(body),rowFields:fields(rows[0]),hasRows:rows.length>0}));
  }catch{console.log('[tosy-check]',JSON.stringify({kind,reachable:false}))}
 }
}
