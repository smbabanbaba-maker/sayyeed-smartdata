// Both the registration UI and authenticated funding API use the same consent version.
// This is a user's enrollment preference, NOT a role or eligibility claim.
export const DVA_CONSENT_VERSION = 'paystack_ng_dva_v1';
export const DVA_CONSENT_TEXT = 'I request a personal wallet deposit account with my selected bank (Wema or Titan) when available and agree to share my full name, verified email and phone number with Paystack and the selected bank.';
export function hasEnrollmentConsent(metadata: unknown): boolean {
  return typeof metadata === 'object' && metadata !== null &&
    (metadata as Record<string, unknown>).paystack_dva_consent === DVA_CONSENT_VERSION;
}
