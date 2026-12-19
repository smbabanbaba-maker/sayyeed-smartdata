import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export function GET(){return NextResponse.json({name:'EL SAYYEED SUB API',website:'https://elsayyeedsub.com.ng',baseUrl:'https://elsayyeedsub.com.ng/api/v1',version:'1',environment:'disabled',livePurchases:false},{headers:{'Cache-Control':'no-store'}})}
