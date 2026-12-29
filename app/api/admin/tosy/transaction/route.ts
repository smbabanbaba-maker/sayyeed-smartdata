import {operator} from '../../../../../lib/faiz-operator';
import {getTosyDataTransaction,readTosyWallet} from '../../../../../lib/tosy';

export const dynamic='force-dynamic';
export const maxDuration=20;

const reply=(body:object,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer'
}});

// Owner-only, read-only diagnostic. This route never submits purchases or changes wallets.
export async function GET(req:Request){
  try{
    const auth=await operator(req);
    if(!auth)return reply({error:'Not authorized.'},403);
    const raw=new URL(req.url).searchParams.get('id');
    if(!raw||!/^\\d{1,16}$/.test(raw))return reply({error:'A valid TOSY transaction ID is required.'},400);
    const id=Number(raw);
    if(!Number.isSafeInteger(id)||id<=0)return reply({error:'Invalid transaction ID.'},400);

    const [transaction,providerBalance]=await Promise.all([
      getTosyDataTransaction(id),
      readTosyWallet(true)
    ]);
    if(!('data' in transaction))return reply({
      purchaseEnabled:false,
      readOnly:true,
      transaction:{status:'unavailable',error:transaction.error},
      providerBalanceKobo:providerBalance
    },503);

    return reply({
      purchaseEnabled:false,
      readOnly:true,
      transaction:{
        id:transaction.data.id,
        status:transaction.data.status,
        balanceBefore:transaction.data.balanceBefore,
        balanceAfter:transaction.data.balanceAfter,
        plan:transaction.data.plan,
        planName:transaction.data.planName,
        planAmount:transaction.data.planAmount
      },
      providerBalanceKobo:providerBalance,
      note:'A failed transaction and a separate refund must be reconciled using the provider transaction history. This read-only check does not authorize a wallet refund or enable checkout.'
    });
  }catch{
    return reply({error:'TOSY diagnostics temporarily unavailable.',purchaseEnabled:false,readOnly:true},503);
  }
}
