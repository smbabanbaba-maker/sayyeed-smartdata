import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export function GET(){return NextResponse.json({name:'Sayyeed SmartData API',version:'1',environment:'sandbox',livePurchases:false},{headers:{'Cache-Control':'no-store'}})}
