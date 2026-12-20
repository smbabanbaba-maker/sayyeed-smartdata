import assert from 'node:assert/strict';
import {faizServiceReference,getFaizServiceReference,faizReferenceForView} from '../lib/faiz-service-reference.ts';
import {faizElectricityRequest,faizTransferRequest,faizSmsRequest,faizExamRequest,faizNinRequest,faizCardFundingRequest,faizValidationRequest} from '../lib/faiz-services.ts';
// Synthetic tests only: no network calls or identity verification.
assert.equal(Object.keys(faizServiceReference).length,9);
assert.equal(getFaizServiceReference('kyc').rates[0].price,30);
assert.equal(getFaizServiceReference('transfer').rates[0].price,25);
assert.equal(getFaizServiceReference('sms').rates[0].price,6);
assert.equal(getFaizServiceReference('exam').rates.length,6);
assert.equal(getFaizServiceReference('validation').rates.length,0);
assert.equal(getFaizServiceReference('__proto__'),undefined);
assert.equal(faizReferenceForView('Bank Transfer'),'transfer');
assert.equal(faizReferenceForView('Virtual Cards'),'virtualcards');
assert.equal(faizReferenceForView('Faiz Data'),undefined);
assert.equal(faizReferenceForView('constructor'),undefined);
const phone='08012345678';
const req=(path,body)=>({path,method:'POST',body});
assert.deepEqual(faizElectricityRequest('abuja-electric','10101010101','prepaid',2000,phone),req('/api/electric/',{serviceID:'abuja-electric',billersCode:'10101010101',variation_code:'prepaid',amount:2000,phone}));
assert.deepEqual(faizTransferRequest('0123456789','011','Synthetic Test',5000,'Test'),req('/api/transfer/',{account_number:'0123456789',bank_code:'011',account_name:'Synthetic Test',amount:5000,note:'Test'}));
assert.deepEqual(faizSmsRequest('TEST',[phone,'09012345678'],'Test'),req('/api/bulksms/',{sendername:'TEST',to:phone+',09012345678',message:'Test'}));
assert.deepEqual(faizExamRequest(1,2),req('/api/exams/',{card_type_id:1,quantity:2}));
assert.deepEqual(faizNinRequest('00000000000',phone),req('/api/verify/',{action:'verify-nin',number_nin:'00000000000',telephoneno:phone}));
assert.deepEqual(faizCardFundingRequest('CRD_TEST',20),req('/api/card/',{action:'fund_card',single_card_id:'CRD_TEST',amount:20}));
assert.deepEqual(faizValidationRequest('dstv','1212121212'),req('/api/validate/',{serviceID:'dstv',billersCode:'1212121212'}));
for(const invalid of [
 ()=>faizElectricityRequest('../invalid','123456','prepaid',100,phone),
 ()=>faizTransferRequest('111','011','Synthetic',10,''),
 ()=>faizTransferRequest('0123456789','011','Synthetic',-10,''),
 ()=>faizSmsRequest('TEST',[phone,phone],'Test'),
 ()=>faizSmsRequest('TEST',[],'Test'),
 ()=>faizExamRequest(0,2),
 ()=>faizNinRequest('1234',phone),
 ()=>faizCardFundingRequest('CRD_TEST',0.001),
 ()=>faizValidationRequest('dstv','bad'),
])assert.throws(invalid);
console.log('Faiz services: nine real reference categories, exact request bodies, fees, safe input checks; no paid calls.');
