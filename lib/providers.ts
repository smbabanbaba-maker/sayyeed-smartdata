// Server-side routing configuration; no purchase execution until secure checkout is implemented.
export type Provider = 'tosy' | 'alrahuz';
export const providerRoutes: Record<string, readonly Provider[]> = {
 'Data':['tosy'], 'Airtime':['tosy'], 'Electricity':['tosy'], 'Cable TV':['tosy'],
 'Service Validation':['tosy'], 'Exam PIN':['alrahuz'], 'Bulk SMS':['alrahuz'],
 'Airtime to Cash':['alrahuz'], 'Gift Cards':['alrahuz'], 'eSIM':['alrahuz'],
 'International Top-up':['alrahuz'], 'Recharge PIN':['alrahuz'], 'Data Card':['alrahuz'],
 'Data Coupon':['alrahuz'], 'Router & MiFi':['alrahuz'], 'Voice & Internet':['alrahuz'],
 'Transfer':[], 'Cards':[], 'KYC Verification':[]
};
export type Quote = {provider:Provider; productKey:string; costKobo:number; available:boolean; expiresAt:number};
export function chooseQuote(service:string, productKey:string, quotes:readonly Quote[], now=Date.now()):Quote|undefined {
 return quotes.filter(q=>providerRoutes[service]?.includes(q.provider)&&q.productKey===productKey&&q.available&&Number.isSafeInteger(q.costKobo)&&q.costKobo>0&&q.expiresAt>now).sort((a,b)=>a.costKobo-b.costKobo)[0];
}
// Never switch providers on pending, timeout, or unknown status.
export function canConsiderFallback(status:string):boolean {return status==='confirmed_failed_no_delivery';}
