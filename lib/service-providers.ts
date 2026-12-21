// Phase 1: Tosy is the only configured new-sale provider. Alrahuz is
// reserved for the next integration; "pending" means no verified endpoint.
// Keep funding and historical order reconciliation independent.
export const providerPriority = ['tosy','alrahuz'] as const;
export const serviceProviders = {
 data:'tosy', faizdata:'tosy', airtime:'tosy', cable:'tosy', electricity:'tosy', validation:'tosy',
 recharge:'alrahuz', sms:'alrahuz', exam:'alrahuz', giftcards:'alrahuz', datacard:'alrahuz', esim:'alrahuz',
 smile:'pending', alpha:'pending', kirani:'pending', flights:'pending', airtimecash:'alrahuz',
 transfer:'pending', funding:'nomba', kyc:'pending', virtualcards:'pending',
} as const;
export type ServiceId=keyof typeof serviceProviders;
// Legacy provider types remain for historical/admin code, not active routing.
export function providerFor(service:string):'tosy'|'alrahuz'|'pending'|'nomba'|'faiz'|'bilal'|undefined {
 return Object.hasOwn(serviceProviders,service)?serviceProviders[service as ServiceId]:undefined;
}
export const serviceIds:Record<string,ServiceId>={
 'Data':'data','Data 1':'data','Data 2':'faizdata','Faiz Data':'faizdata','Airtime':'airtime','Cable TV':'cable','Electricity':'electricity','Recharge PIN':'recharge',
 'Bulk SMS':'sms','Exam PIN':'exam','Gift Cards':'giftcards','Data Card':'datacard','eSIM':'esim',
 'Smile':'smile','Alpha':'alpha','Kirani':'kirani','Flight Booking':'flights','Airtime to Cash':'airtimecash','Service Validation':'validation',
 'Bank Transfer':'transfer','Fund Wallet':'funding','KYC Verification':'kyc','Virtual Cards':'virtualcards',
};
