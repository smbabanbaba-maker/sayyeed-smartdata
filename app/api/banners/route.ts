import {admin} from '../../../lib/nomba';
import {validPlacement,bannerLive,type Banner} from '../../../lib/banners';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const placement=new URL(req.url).searchParams.get('placement');
 if(!validPlacement(placement))return Response.json({error:'Invalid placement'},{status:400});
 try{const r=await admin().from('sayyeed_banners').select('placement,slot,title,subtitle,target,image_data,enabled,starts_at,ends_at,updated_at').eq('placement',placement).eq('enabled',true).order('slot');
 if(r.error)throw Error();
 const items=(r.data as Banner[]).filter(b=>bannerLive(b));const tag='"'+items.map(i=>i.slot+':'+i.updated_at).join('|')+'"';if(req.headers.get('if-none-match')===tag)return new Response(null,{status:304,headers:{ETag:tag,'Cache-Control':'no-cache'}});return Response.json({items},{headers:{ETag:tag,'Cache-Control':'no-cache'}});
 }catch{return Response.json({items:[]},{status:503,headers:{'Cache-Control':'no-store'}})}
}
