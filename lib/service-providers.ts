// TOSY is the sole VTU supplier. Wallet funding remains a separate payment rail.
export const providerPriority = ['tosy'] as const;
export const serviceProviders = {
 data:'tosy', faizdata:'tosy', airtime:'tosy', cable:'tosy', electricity:'tosy', validation:'tosy',
 offline:'tosy', recharge:'tosy', sms:'tosy', exam:'tosy', giftcards:'tosy', datacard:'tosy', esim:'tosy',
 smile:'tosy', alpha:'tosy', kirani:'tosy', coupon:'tosy', router:'tosy', voice:'tosy', international:'tosy', airtimecash:'tosy', flights:'pending',
 transfer:'pending', funding:'nomba', kyc:'pending', virtualcards:'pending',
} as const;
export type ServiceId=keyof typeof serviceProviders;
export function providerFor(service:string):'tosy'|'pending'|'nomba'|'faiz'|'bilal'|'alrahuz'|undefined {
 return Object.hasOwn(serviceProviders,service)?serviceProviders[service as ServiceId]:undefined;
}
export const serviceIds:Record<string,ServiceId>={
 'Data':'data','Data 1':'data','Data 2':'faizdata','Faiz Data':'faizdata','Airtime':'airtime','Cable TV':'cable','Electricity':'electricity','Recharge PIN':'recharge',
 'Offline Data':'offline','Bulk SMS':'sms','Exam PIN':'exam','Gift Cards':'giftcards','Data Card':'datacard','eSIM':'esim',
 'Data Coupon':'coupon','Router & MiFi':'router','Voice & Internet':'voice','International Top-up':'international','Smile':'smile','Alpha':'alpha','Kirani':'kirani','Flight Booking':'flights','Airtime to Cash':'airtimecash','Service Validation':'validation',
 'Bank Transfer':'transfer','Fund Wallet':'funding','KYC Verification':'kyc','Virtual Cards':'virtualcards',
};
