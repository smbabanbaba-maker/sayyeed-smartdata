// Select a provider before submitting an order. Never retry an ambiguous payment.
export type VtuProvider = 'tosy' | 'faiz' | 'bilal';
export const dataChannels = [{id:'data1',provider:'tosy'},{id:'data2',provider:'faiz'}] as const;
const defaultOrder = ['tosy','faiz','bilal'] as const;
const overrides: Record<string, readonly VtuProvider[]> = {
  airtime: ['faiz'], electricity: ['tosy'], cable: ['tosy'],
  sms: ['tosy','bilal'], kyc: ['faiz'], transfer: ['faiz'],
  data1: ['tosy'], data2: ['faiz'],
};
const remaining = new Set(['recharge','exam','giftcards','datacard','esim','smile','alpha','kirani','flights','airtimecash','validation','virtualcards','edudata','spectranet','router','voice','international','datacoupon']);
export function candidates(service: string): readonly VtuProvider[] {
  if (Object.hasOwn(overrides,service)) return overrides[service];
  return remaining.has(service) ? defaultOrder : [];
}
export function selectProvider(service: string, verifiedAvailable: ReadonlySet<VtuProvider>): VtuProvider | undefined {
  return candidates(service).find(provider => verifiedAvailable.has(provider));
}
// Wallet funding is intentionally outside VTU routing.
