// Pure request builders using the authenticated Faiz Developer Hub examples.
// No vendor HTTP calls. Prices, product IDs, status reconciliation, consent,
// and account eligibility must be verified before creating any checkout route.
const positiveInt=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
const amountOk=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>0&&Number.isSafeInteger(Math.round(value*100))&&Math.abs(value*100-Math.round(value*100))<1e-6;
const matches=(value:unknown,re:RegExp):value is string=>typeof value==='string'&&re.test(value);
const phoneOk=(value:unknown)=>matches(value,/^0[789]\d{9}$/);
const serviceOk=(value:unknown)=>matches(value,/^[a-z0-9]+(?:-[a-z0-9]+)*$/)&&String(value).length<=80;
const codeOk=(value:unknown)=>matches(value,/^\d{5,24}$/);
const bounded=(value:unknown,max:number):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
const request=<P extends string,B extends object>(path:P,body:B)=>({path,method:'POST' as const,body});

export function faizElectricityRequest(serviceID:string,billersCode:string,variation_code:'prepaid'|'postpaid',amount:number,phone:string){
 if(!serviceOk(serviceID)||!codeOk(billersCode)||!['prepaid','postpaid'].includes(variation_code)||!amountOk(amount)||!phoneOk(phone))throw Error('Invalid electricity request');
 return request('/api/electric/',{serviceID,billersCode,variation_code,amount,phone});
}
export function faizTransferRequest(account_number:string,bank_code:string,account_name:string,amount:number,note:string){
 // Bank code and account name must come from a verified bank lookup.
 if(!matches(account_number,/^\d{10}$/)||!matches(bank_code,/^\d{3,6}$/)||!bounded(account_name,120)||!amountOk(amount)||typeof note!=='string'||note.length>80||/[\u0000-\u001f\u007f]/.test(note))throw Error('Invalid transfer request');
 return request('/api/transfer/',{account_number,bank_code,account_name,amount,note});
}
export function faizSmsRequest(sendername:string,recipients:readonly string[],message:string){
 if(!matches(sendername,/^[a-zA-Z0-9_ ]{1,11}$/)||!sendername.trim()||!Array.isArray(recipients)||!recipients.length||recipients.length>500||!recipients.every(phoneOk)||new Set(recipients).size!==recipients.length||typeof message!=='string'||!message.trim()||message.length>1600)throw Error('Invalid SMS request');
 return request('/api/bulksms/',{sendername,to:recipients.join(','),message});
}
export function faizExamRequest(card_type_id:number,quantity:number){
 if(!positiveInt(card_type_id)||!positiveInt(quantity))throw Error('Invalid exam request');
 return request('/api/exams/',{card_type_id,quantity});
}
// Only the example NIN flow is documented, not the BVN request contract.
// No personal data is collected or transmitted by this helper.
export function faizNinRequest(number_nin:string,telephoneno:string){
 if(!matches(number_nin,/^\d{11}$/)||!phoneOk(telephoneno))throw Error('Invalid NIN request');
 return request('/api/verify/',{action:'verify-nin' as const,number_nin,telephoneno});
}
export function faizCardFundingRequest(single_card_id:string,amount:number){
 if(!matches(single_card_id,/^[A-Za-z0-9_-]{1,128}$/)||!amountOk(amount))throw Error('Invalid card funding request');
 return request('/api/card/',{action:'fund_card' as const,single_card_id,amount});
}
export function faizValidationRequest(serviceID:string,billersCode:string){
 if(!serviceOk(serviceID)||!codeOk(billersCode))throw Error('Invalid validation request');
 return request('/api/validate/',{serviceID,billersCode});
}
// A2C documents otp, verify and submit, including a SIM PIN in submit.
// Do not implement collection of SIM PIN or OTP until a secure provider-owned
// authorization flow and reconciliation have been confirmed.
