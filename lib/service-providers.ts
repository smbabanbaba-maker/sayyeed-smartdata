// Provider priority is product-specific, not a retry order for payments.
// Never switch providers after a purchase may have been submitted.
// Select Tosy for overlapping service families, including those not yet verified
// for API checkout. Faiz supplies distinct products, then Bilal. Wallet funding
// is independent of this ordering. A missing or stale quote is not proof of absence.
export const providerPriority = ['tosy','faiz','bilal'] as const;
export const serviceProviders = {
 data:'tosy', faizdata:'faiz', airtime:'tosy', cable:'tosy', electricity:'tosy', recharge:'tosy',
 sms:'tosy', exam:'tosy', giftcards:'bilal', datacard:'bilal', esim:'bilal',
 smile:'bilal', alpha:'bilal', kirani:'bilal', flights:'bilal', airtimecash:'tosy', validation:'tosy',
 transfer:'faiz', funding:'nomba', kyc:'faiz', virtualcards:'faiz',
} as const;
export type ServiceId=keyof typeof serviceProviders;
export function providerFor(service:string) {
 return Object.hasOwn(serviceProviders,service)?serviceProviders[service as ServiceId]:undefined;
}
export const serviceIds:Record<string,ServiceId>={
 'Data':'data','Data 1':'data','Data 2':'faizdata','Faiz Data':'faizdata','Airtime':'airtime','Cable TV':'cable','Electricity':'electricity','Recharge PIN':'recharge',
 'Bulk SMS':'sms','Exam PIN':'exam','Gift Cards':'giftcards','Data Card':'datacard','eSIM':'esim',
 'Smile':'smile','Alpha':'alpha','Kirani':'kirani','Flight Booking':'flights','Airtime to Cash':'airtimecash','Service Validation':'validation',
 'Bank Transfer':'transfer','Fund Wallet':'funding','KYC Verification':'kyc','Virtual Cards':'virtualcards',
};
