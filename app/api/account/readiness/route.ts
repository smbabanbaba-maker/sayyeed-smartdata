import {fundingEnabled, depositPolicy, accountTier, publicTierOneLimits, plannedHigherTierLimits} from '../../../../lib/paystack';
import {sakAllowed} from '../../../../lib/bilal-sak';
import {tosyPilotAllowed} from '../../../../lib/tosy';
import {admin} from '../../../../lib/nomba';
import {customerDataAvailable} from '../../../../lib/customer-data';
import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request:Request){
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
 if(!token||token.length>8192)return reply({error:'Authentication required'},401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)return reply({error:'Authentication unavailable'},503);
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}});
  const {data,error}=await db.auth.getUser(token);
  if(error||!data.user)return reply({error:'Authentication required'},401);
  const user=data.user;
  const verified=!!user.email_confirmed_at;
  // These are capabilities, not claims that checkout or account assignment has succeeded.
  const ledger=await db.rpc('sayyeed_wallet_summary',{});
  const valid=!ledger.error&&typeof ledger.data?.balance_kobo==='string'&&Array.isArray(ledger.data?.entries);
  const funding=verified&&fundingEnabled(user.id);
  const publicFunding=funding&&process.env.PAYSTACK_PUBLIC_FUNDING_ENABLED==='true'&&process.env.PAYSTACK_IDENTITY_MODE==='basic-approved';
  const operatorFunding=funding&&process.env.PAYSTACK_PILOT_TRANSFERS_ENABLED==='true'&&user.id===process.env.PAYSTACK_OPERATOR_USER_ID;
  const policy=publicFunding||operatorFunding?depositPolicy(user.id):null;
  const publicPurchases=verified&&await customerDataAvailable(admin());
  const tier={level:accountTier,launchLimits:publicTierOneLimits,plannedHigherTierLimits,activeDepositLimits:policy?{max:policy.max,daily:policy.daily}:null,upgradeAvailable:false,fundingAvailable:!!policy,publicPurchases};
  const operator=verified&&(user.id===process.env.PAYSTACK_OPERATOR_USER_ID||user.id===process.env.NOMBA_TEST_OPERATOR_USER_ID);
  return reply({tier,operator,account:verified?'verified':'unverified',walletLedger:valid?'reachable':'unverified',catalogConfigured:Boolean(process.env.BILAL_API_KEY&&!process.env.BILAL_API_KEY.trim().startsWith('sk_test_')),paymentGateway:verified&&fundingEnabled(user.id)?'Bank funding enabled':'not enabled',funding:verified&&fundingEnabled(user.id),pilotData:verified&&tosyPilotAllowed(user.id),pilotSak:verified&&sakAllowed(user.id),livePurchases:publicPurchases,refunds:false,developerSandbox:false});
 }catch{return reply({error:'Service temporarily unavailable'},503)}
}
