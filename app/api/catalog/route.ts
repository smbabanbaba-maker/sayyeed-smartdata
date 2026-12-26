import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export async function GET(){
 return NextResponse.json({available:false,purchasable:false,plans:[],networks:[],discos:[],message:'Service providers are being reconfigured.'},{status:503,headers:{'Cache-Control':'no-store'}});
}
