// Provider priority is product-specific, not a retry order for payments.
// Never switch providers after a purchase may have been submitted.
export const providerPriority = ['tosy','bilal','nomba','faiz'] as const;
export const serviceProviders = {
 data:'tosy', faizdata:'faiz', airtime:'faiz', cable:'tosy', electricity:'tosy', recharge:'bilal',
 sms:'bilal', exam:'bilal', giftcards:'bilal', datacard:'bilal', esim:'bilal',
 smile:'bilal', alpha:'bilal', kirani:'bilal', flights:'bilal', airtimecash:'bilal', validation:'tosy',
 transfer:'nomba', funding:'nomba', kyc:'faiz', virtualcards:'faiz',
} as const;
export type ServiceId=keyof typeof serviceProviders;
export function providerFor(service:string) {
 return Object.hasOwn(serviceProviders,service)?serviceProviders[service as ServiceId]:undefined;
}
export const serviceIds:Record<string,ServiceId>={
 'Data':'data','Faiz Data':'faizdata','Airtime':'airtime','Cable TV':'cable','Electricity':'electricity','Recharge PIN':'recharge',
 'Bulk SMS':'sms','Exam PIN':'exam','Gift Cards':'giftcards','Data Card':'datacard','eSIM':'esim',
 'Smile':'smile','Alpha':'alpha','Kirani':'kirani','Flight Booking':'flights','Airtime to Cash':'airtimecash','Service Validation':'validation',
 'Bank Transfer':'transfer','Fund Wallet':'funding','KYC Verification':'kyc','Virtual Cards':'virtualcards',
};
