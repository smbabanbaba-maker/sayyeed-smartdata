/** Categorize the provider's stated validity without changing or inventing its actual duration. */
export function dataValidityGroup(validity:string):'Daily'|'Weekly'|'Monthly'|'Other'{
 const v=validity.toLowerCase().trim();
 if(/\b(?:daily|night|hour|hours)\b/.test(v)||/\d+\s*(?:hours?|hrs?)\b/.test(v))return 'Daily';
 if(/\b(?:weekly|week|weeks)\b/.test(v)||/\d+\s*w(?:eeks?)?\b/.test(v))return 'Weekly';
 if(/\b(?:monthly|month|months)\b/.test(v)||/\d+\s*m(?:onths?)?\b/.test(v))return 'Monthly';
 const d=v.match(/(\d+)\s*days?\b/);
 if(d){const n=Number(d[1]);return n<=3?'Daily':n<=14?'Weekly':n<=31?'Monthly':'Other'}
 return 'Other';
}
