import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export async function GET(){
 return NextResponse.json({available:false,items:[],options:[],purchasable:false,live:false,message:'Service providers are being reconfigured.'},{status:503,headers:{'Cache-Control':'no-store'}});
}
