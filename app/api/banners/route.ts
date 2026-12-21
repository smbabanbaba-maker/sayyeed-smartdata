import {admin} from '../../../lib/nomba';
import {validPlacement,bannerLive,type Banner} from '../../../lib/banners';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const placement=new URL(req.url).searchParams.get('placement');
 if(!validPlacement(placement))return Response.json({error:'Invalid placement'},{status:400});
 try{const r=await admin().from('sayyeed_banners').select('placement,slot,title,subtitle,target,image_data,enabled,starts_at,ends_at,updated_at').eq('placement',placement).eq('enabled',true).order('slot');
 if(r.error)throw Error();
 return Response.json({items:(r.data as Banner[]).filter(b=>bannerLive(b))},{headers:{'Cache-Control':'public, max-age=0, s-maxage=15, stale-while-revalidate=15'}});
 }catch{return Response.json({items:[]},{status:503,headers:{'Cache-Control':'no-store'}})}
}
