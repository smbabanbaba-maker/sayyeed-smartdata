import {NextResponse} from 'next/server';

export const dynamic='force-dynamic';

const groups = [
  {id:'internet-airtime',name:'Internet & Airtime',services:['data','airtime','offline-data','esim','smile','alpha','kirani','data-card','recharge-pin','data-coupon','router-mifi','voice-internet','international-topup']},
  {id:'bills-education-travel',name:'Bills, Education & Travel',services:['electricity','cable-tv','exam-pin','flight-booking']},
  {id:'wallet-payments',name:'Wallet & Payments',services:['wallet-balance','fund-wallet','bank-transfer','virtual-cards','airtime-to-cash','withdrawal']},
  {id:'cards-business',name:'Cards & Business Services',services:['gift-cards','bulk-sms','kyc-verification','service-validation']},
  {id:'other-services',name:'Other Services',services:['edu-data','spectranet','insurance','coupons','logistics','marketplace']},
];

export function GET() {
  return NextResponse.json({
    name:'EL SAYYEED SUB API',
    version:'1',
    catalogueType:'service-directory',
    note:'This directory lists platform capabilities. Each service requires a verified supplier and explicit production enablement before live transactions are accepted.',
    groups:groups.map(group=>({...group,services:group.services.map(id=>({id,status:'integration_required',livePurchases:false}))})),
    endpoints:{status:'GET /api/v1/status',catalog:'GET /api/v1/catalog'},
  },{headers:{'Cache-Control':'public, max-age=60, s-maxage=60'}});
}
