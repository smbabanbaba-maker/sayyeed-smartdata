// Authenticated Faiz dashboard: Developer Hub > Documentation and Services >
// Service Pricing / Exam Hub, viewed 20 Dec 2026. Consumer-listed fees are
// reference information, not verified API account costs or transaction quotes.
export const FAIZ_REFERENCE_DATE='2026-12-20';
type Rate={name:string;price:number;unit:'NGN'|'PCT'};
type Service={title:string;description:string;path:string;rates:readonly Rate[];note?:string;options?:readonly string[]};
const fee=(name:string,price:number):Rate=>({name,price,unit:'NGN'});
const pct=(name:string,price:number):Rate=>({name,price,unit:'PCT'});
export const faizServiceReference={
 airtime:{title:'Airtime',description:'Mobile network top-up',path:'/api/topup/',rates:[pct('MTN network charge',10),pct('Airtel network charge',20),pct('Glo network charge',50),pct('9mobile network charge',50)],note:'Faiz lists percentage charges; the API network mapping and actual account pricing still need confirmation.'},
 electricity:{title:'Electricity',description:'Prepaid and postpaid electricity payments',path:'/api/electric/',rates:[fee('Electricity token fee',50)],note:'The fee excludes the electricity amount. Tosy remains the selected electricity provider.'},
 transfer:{title:'Bank Transfer',description:'Transfer to a Nigerian bank account',path:'/api/transfer/',rates:[fee('Bank transfer fee',25)],note:'Account-name verification, transfer fees and settlement must be confirmed first.'},
 sms:{title:'Bulk SMS',description:'Send SMS to up to 500 recipients in one request',path:'/api/bulksms/',rates:[fee('SMS per unit',6)],note:'Message segmentation and API account charges have not been confirmed.'},
 exam:{title:'Exam PIN',description:'Exam result-checking products',path:'/api/exams/',rates:[fee('WAEC Scratch Card',3400),fee('NECO Token',2100),fee('NABTEB Scratch Card',1580),fee('WAEC Verification PIN',5900),fee('NBAIS Scratch Card',1580),fee('Examinify Biometric Token',550)],note:'Listed unit prices from Exam Hub. Actual API card-type IDs and delivery must be confirmed.'},
 kyc:{title:'KYC Verification',description:'Identity verification',path:'/api/verify/',rates:[fee('KYC verification fee',30)],options:['NIN verification','BVN verification (method not yet documented)'],note:'Do not enter NIN or BVN until secure, consent-based verification is enabled. This service does not automatically upgrade account limits.'},
 virtualcards:{title:'Virtual Cards',description:'USD virtual card services',path:'/api/card/',rates:[pct('Card creation fee',3),pct('Card funding fee',2)],options:['Create card','Fund card','Card status and history','Withdraw from card'],note:'Card issuance, exchange rate, eligibility and the fee base must be verified.'},
 validation:{title:'Service Validation',description:'Verify TV smartcard or electricity meter',path:'/api/validate/',rates:[],options:['TV smartcard verification','Electricity meter verification'],note:'No fee was published for validation. No account details are collected until the service is enabled.'},
 airtimecash:{title:'Airtime to Cash',description:'Convert airtime to wallet funds',path:'/api/a2c/',rates:[fee('Airtime to cash fee',50)],note:'The conversion rate, secure authorization flow and settlement are not verified. Do not enter your SIM PIN.'},
} as const satisfies Record<string,Service>;
export type FaizReferenceService=keyof typeof faizServiceReference;
export function getFaizServiceReference(id:string):Service|undefined {
 return Object.hasOwn(faizServiceReference,id)?faizServiceReference[id as FaizReferenceService]:undefined;
}
export const faizReferenceViews:Record<string,FaizReferenceService>={
 Airtime:'airtime',Electricity:'electricity','Bank Transfer':'transfer',Transfer:'transfer','Bulk SMS':'sms','Exam PIN':'exam','KYC Verification':'kyc','Virtual Cards':'virtualcards',Cards:'virtualcards','Service Validation':'validation','Airtime to Cash':'airtimecash',
};
export function faizReferenceForView(view:string):FaizReferenceService|undefined{
 return Object.hasOwn(faizReferenceViews,view)?faizReferenceViews[view]:undefined;
}
