import {operator} from '../../../../lib/faiz-operator';
import {validPlacement,bannerTargets} from '../../../../lib/banners';
export const dynamic='force-dynamic';
const reply=(b:object,status=200)=>Response.json(b,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{const a=await operator(req);if(!a)return reply({error:'Not authorized'},403);
 const p=new URL(req.url).searchParams.get('placement');if(!validPlacement(p))return reply({error:'Invalid placement'},400);
 const r=await a.db.from('sayyeed_banners').select('*').eq('placement',p).order('slot');
 return r.error?reply({error:'Could not load banners'},503):reply({items:r.data});
 }catch{return reply({error:'Unavailable'},503)}
}
function validDate(x:unknown){return x===null||(typeof x==='string'&&x.length<=40&&Number.isFinite(Date.parse(x)))}
function validImage(x:unknown){if(x===null)return true;if(typeof x!=='string'||x.length>400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x))return false;const bytes=Buffer.from(x.slice(23),'base64');return bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217}
export async function POST(req:Request){
 try{const a=await operator(req);if(!a)return reply({error:'Not authorized'},403);
 if(Number(req.headers.get('content-length')||0)>450000)return reply({error:'Image is too large'},413);
 const x=await req.json();
 if(!validPlacement(x.placement)||!Number.isInteger(x.slot)||x.slot<1||x.slot>6)return reply({error:'Invalid placement or slot'},400);
 if(x.action==='remove'){const r=await a.db.from('sayyeed_banners').delete().eq('placement',x.placement).eq('slot',x.slot);return r.error?reply({error:'Could not remove banner'},503):reply({ok:true})}
 if(x.action!=='save'||typeof x.title!=='string'||!x.title.trim()||x.title.length>80||typeof x.subtitle!=='string'||x.subtitle.length>140||!(bannerTargets as readonly string[]).includes(x.target)||typeof x.enabled!=='boolean'||!validDate(x.starts_at)||!validDate(x.ends_at)||(x.starts_at&&x.ends_at&&Date.parse(x.ends_at)<=Date.parse(x.starts_at))||!validImage(x.image_data))return reply({error:'Check title, dates and image (JPEG up to 300 KB).'},400);
 const r=await a.db.from('sayyeed_banners').upsert({placement:x.placement,slot:x.slot,title:x.title.trim(),subtitle:x.subtitle.trim(),target:x.target,image_data:x.image_data,enabled:x.enabled,starts_at:x.starts_at,ends_at:x.ends_at,updated_at:new Date().toISOString()},{onConflict:'placement,slot'});
 return r.error?reply({error:'Could not save banner'},503):reply({ok:true});
 }catch{return reply({error:'Unavailable'},503)}
}
