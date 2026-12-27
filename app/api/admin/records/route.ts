import {operator} from '../../../../lib/faiz-operator';
export const dynamic='force-dynamic';
const reply=(b:object,status=200)=>Response.json(b,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{const a=await operator(req);if(!a)return reply({error:'Not authorized'},403);const q=new URL(req.url).searchParams;
 const page=Number(q.get('page')||0);if(!Number.isSafeInteger(page)||page<0||page>2500)return reply({error:'Invalid page'},400);
 if(q.get('view')==='customers'){const r=await a.db.rpc('sayyeed_admin_customers',{q:(q.get('search')||'').trim().slice(0,100),offset_rows:page*40});return r.error?reply({error:'Unavailable'},503):reply(r.data);}
 if(q.get('view')==='report'){const days=Number(q.get('days')||0);if(![0,1,7,30,365].includes(days))return reply({error:'Invalid date range'},400);const r=await a.db.rpc('sayyeed_admin_report',{days});return r.error?reply({error:'Unavailable'},503):reply(r.data);}
 if(q.get('view')==='deposits'){const state=q.get('state')||'all';let query=a.db.from('sayyeed_paystack_deposits').select('transaction_id,state,gross_kobo,fee_kobo,credit_kobo,created_at',{count:'exact'}).order('created_at',{ascending:false}).range(page*40,page*40+39);if(state!=='all'){if(!['credited','review'].includes(state))return reply({error:'Invalid status'},400);query=query.eq('state',state)}const r=await query;return r.error?reply({error:'Unavailable'},503):reply({items:r.data,total:r.count});}
 if(q.get('view')==='orders'){const state=q.get('state')||'all',search=(q.get('search')||'').trim();let query=a.db.from('sayyeed_orders').select('ref,uid,service,network,cost,state,created_at,sayyeed_alrahuz_orders(order_ref)',{count:'exact'}).order('created_at',{ascending:false}).range(page*40,page*40+39);
 if(state!=='all'){if(!['success','pending','refunded'].includes(state))return reply({error:'Invalid status'},400);query=query.eq('state',state);}
 if(search){if(!/^[a-zA-Z0-9 &-]{1,80}$/.test(search))return reply({error:'Invalid search'},400);query=/^[0-9a-f-]{36}$/.test(search)?query.eq('ref',search):query.ilike('service','%'+search+'%');}
 const r=await query;return r.error?reply({error:'Unavailable'},503):reply({items:r.data,total:r.count});}
 return reply({error:'Invalid view'},400);
 }catch{return reply({error:'Unavailable'},503)}
}