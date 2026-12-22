import type {admin} from './nomba';
export const pricingServices=['Data','Data · Tosy','Data · Alrahuz','Airtime','Smile','Alpha','Kirani','Voice & Internet','Router & MiFi','Cable TV','Exam PIN','Recharge PIN','Data Card','Data Coupon','Electricity','Bulk SMS','Airtime to Cash','International Top-up','eSIM','Gift Cards'] as const;
export const pricingTitle:Record<string,string>={data:'Data',offline:'Data',airtime:'Airtime',smile:'Smile',alpha:'Alpha',kirani:'Kirani',voice:'Voice & Internet',router:'Router & MiFi',cable:'Cable TV',exam:'Exam PIN',recharge:'Recharge PIN',datacard:'Data Card',coupon:'Data Coupon',electricity:'Electricity',sms:'Bulk SMS',airtimecash:'Airtime to Cash',international:'International Top-up',esim:'eSIM',giftcards:'Gift Cards'};
export type PricingPolicy={global_bps:number|null;overrides:Record<string,number>;paused:string[];version:number;updated_at:string};
export async function readPricing(db:ReturnType<typeof admin>):Promise<PricingPolicy>{
 const r=await db.from('sayyeed_pricing_policy').select('global_bps,overrides,paused,version,updated_at').eq('id',1).single();
 if(r.error||!r.data)throw Error('Pricing unavailable');return r.data as PricingPolicy;
}
export const markup=(p:PricingPolicy,s:string)=>p.overrides[s]??p.global_bps;
export const dataMarkup=(p:PricingPolicy,provider:'tosy'|'alrahuz')=>p.overrides[provider==='tosy'?'Data · Tosy':'Data · Alrahuz']??p.overrides.Data??p.global_bps;
export const dataMarkup=(p:PricingPolicy,provider:'tosy'|'alrahuz')=>p.overrides[provider==='tosy'?'Data · Tosy':'Data · Alrahuz']??p.overrides.Data??p.global_bps;
export const isOpen=(p:PricingPolicy,s:string)=>!p.paused.includes(s);
export const priceKobo=(cost:number,bps:number)=>Math.ceil(cost*(10000+bps)/10000);
export const dataPrice=(cost:number,legacy:number,p:PricingPolicy,provider:'tosy'|'alrahuz'='tosy')=>{const bps=dataMarkup(p,provider);return bps==null?legacy:priceKobo(cost,bps)/100};
