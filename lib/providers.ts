// Single-provider routing: all supported VTU services use TOSY only.
export type Provider = 'tosy';
export const providerRoutes: Record<string, readonly Provider[]> = {
 'Data':['tosy'], 'Airtime':['tosy'], 'Electricity':['tosy'], 'Cable TV':['tosy'],
 'Service Validation':['tosy'], 'Exam PIN':['tosy'], 'Bulk SMS':['tosy'],
 'Airtime to Cash':['tosy'], 'Gift Cards':['tosy'], 'eSIM':['tosy'],
 'International Top-up':['tosy'], 'Recharge PIN':['tosy'], 'Data Card':['tosy'],
 'Data Coupon':['tosy'], 'Router & MiFi':['tosy'], 'Voice & Internet':['tosy'],
 'Transfer':[], 'Cards':[], 'KYC Verification':[]
};
export type Quote = {provider:Provider; productKey:string; costKobo:number; available:boolean; expiresAt:number};
export function chooseQuote(service:string, productKey:string, quotes:readonly Quote[], now=Date.now()):Quote|undefined {
 return quotes.filter(q=>providerRoutes[service]?.includes(q.provider)&&q.productKey===productKey&&q.available&&Number.isSafeInteger(q.costKobo)&&q.costKobo>0&&q.expiresAt>now).sort((a,b)=>a.costKobo-b.costKobo)[0];
}
// No cross-provider fallback is permitted, including after a confirmed failure.
export function canConsiderFallback(_status:string):boolean {return false;}
