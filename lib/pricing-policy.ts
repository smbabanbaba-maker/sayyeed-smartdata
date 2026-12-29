import type {admin} from './nomba';
export const pricingServices=['Data','Data · TOSY','Airtime','Smile','Alpha','Kirani','Voice & Internet','Router & MiFi','Cable TV','Exam PIN','Recharge PIN','Data Card','Data Coupon','Electricity','Bulk SMS','Airtime to Cash','International Top-up','eSIM','Gift Cards'] as const;
export const pricingTitle:Record<string,string>={data:'Data',offline:'Data',airtime:'Airtime',smile:'Smile',alpha:'Alpha',kirani:'Kirani',voice:'Voice & Internet',router:'Router & MiFi',cable:'Cable TV',exam:'Exam PIN',recharge:'Recharge PIN',datacard:'Data Card',coupon:'Data Coupon',electricity:'Electricity',sms:'Bulk SMS',airtimecash:'Airtime to Cash',international:'International Top-up',esim:'eSIM',giftcards:'Gift Cards'};
export type PricingPolicy={global_bps:number|null;overrides:Record<string,number>;paused:string[];version:number;updated_at:string};
export async function readPricing(db:ReturnType<typeof admin>):Promise<PricingPolicy>{
 const r=await db.from('sayyeed_pricing_policy').select('global_bps,overrides,paused,version,updated_at').eq('id',1).single();
 if(r.error||!r.data)throw Error('Pricing unavailable');
 const row=r.data as PricingPolicy;
 // Hide retired provider-specific pricing while retaining its historical audit record.
 const {['Data · Alrahuz']: _retired, ...overrides}=row.overrides??{};
 return {...row,overrides,paused:(row.paused??[]).filter(s=>s!=='Data · Alrahuz')};
}
export const markup=(p:PricingPolicy,s:string)=>p.overrides[s]??p.global_bps;
export const dataMarkup=(p:PricingPolicy,provider:'alrahuz'|'tosy'='tosy')=>provider==='alrahuz'?(p.overrides.Data??p.global_bps??500):(p.overrides['Data · Tosy']??p.overrides['Data · TOSY']??p.overrides.Data??p.global_bps??500);
export const isOpen=(p:PricingPolicy,s:string)=>!(s==='Data · TOSY'?p.paused.includes(s)||p.paused.includes('Data · Tosy'):p.paused.includes(s));
export const priceKobo=(cost:number,bps:number)=>Math.ceil(cost*(10000+bps)/10000);
export const dataPrice=(cost:number,_legacy:number,p:PricingPolicy)=>priceKobo(cost,dataMarkup(p))/100;
