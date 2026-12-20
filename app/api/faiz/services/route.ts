import {NextResponse} from 'next/server';
import {FAIZ_REFERENCE_DATE,getFaizServiceReference} from '../../../../lib/faiz-service-reference';
export const dynamic='force-dynamic';
export function GET(req:Request){
 const id=new URL(req.url).searchParams.get('service')||'';
 const s=getFaizServiceReference(id);
 if(!s)return NextResponse.json({available:false,purchasable:false,error:'Unknown service'},{status:404,headers:{'Cache-Control':'no-store'}});
 // These are public-facing reference fees, not an API quote or a payment option.
 return NextResponse.json({available:true,purchasable:false,live:false,asOf:FAIZ_REFERENCE_DATE,title:s.title,description:s.description,rates:s.rates,options:s.options||[],note:"Indicative rates; payment is not yet available."},{headers:{'Cache-Control':'no-store'}});
}
