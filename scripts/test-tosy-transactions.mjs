import assert from 'node:assert/strict';
process.env.TOSY_API_KEY='mock-read-only-token';
const calls=[];
globalThis.fetch=async (url,init={})=>{
 calls.push({url:String(url),method:init.method||'GET',headers:init.headers||{}});
 if(String(url).endsWith('/api/data/1429115'))return Response.json({id:1429115,network:1,ident:'private-ident',balance_before:'3902.0',balance_after:'3652.0',mobile_number:'09000000000',plan:279,Status:'failed',plan_name:'500.0MB',plan_amount:'250.0'});
 return Response.json({count:1,next:null,previous:null,results:[{id:1429115,network:1,ident:'private-ident',balance_before:'3902.0',balance_after:'3652.0',mobile_number:'09000000000',plan:279,Status:'failed',plan_name:'500.0MB',plan_amount:'250.0'}]});
};
const tosy=await import('../lib/tosy.ts');
const parsed=tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'successful'});
assert.equal(parsed?.planAmountKobo,25000,'decimal supplier amount must parse to exact kobo');
assert.equal(parsed?.status,'success');
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'failed'} )?.status,'failed');
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'successful',success:false}),null,'provider error response must not be trusted');
const all=await tosy.getTosyDataTransactions();
assert.equal(all.ok,true);
assert.equal(all.data.count,1);
assert.equal(all.data.results[0].id,1429115);
assert.equal(all.data.results[0].status,'failed');
assert.equal(all.data.results[0].balanceBefore,'3902.0');
assert.equal(JSON.stringify(all).includes('09000000000'),false,'phone numbers must not be exposed in normalized transaction data');
const one=await tosy.getTosyDataTransaction(1429115);
assert.equal(one.ok,true);
assert.equal(one.data.status,'failed');
assert.equal(one.data.plan,279);
assert.equal(one.data.balanceAfter,'3652.0');
assert.equal(one.data.ident,'private-ident');
assert.equal(one.data.mobileNumber,'09000000000');
assert.equal(one.data.planAmountKobo,25000);
assert.equal((await tosy.getTosyDataTransaction(-1)).error,'invalid_transaction_id');
assert.equal(calls.length,2);
for(const call of calls){
 assert.equal(call.method,'GET');
 assert.equal(call.headers.Authorization,'Token mock-read-only-token');
}
assert.equal(calls[0].url,'https://tosyconcept.com/api/data/');
assert.equal(calls[1].url,'https://tosyconcept.com/api/data/1429115');
assert.equal(tosy.normalizeTosyTransactionState('processing'),'pending');
assert.equal(tosy.normalizeTosyTransactionState('successful'),'success');
assert.equal(tosy.normalizeTosyTransactionState('mystery'),'unknown');
assert.equal(tosy.parseTosyDataTransactions({count:1,results:[{id:'bad'}]}),null);

const providerOrder=tosy.parseTosyProviderOrder({data:{id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'failed'}});
assert.deepEqual(providerOrder,{id:1429115,ident:'private-ident',network:1,plan:279,mobileNumber:'09000000000',planAmountKobo:25000,status:'failed'});
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'failed'}).id,1429115);
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'bad',Status:'failed'}),null);
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250.00',Status:'failed',success:false}),null);
assert.equal(tosy.parseTosyProviderOrder({id:1429115,ident:'private-ident',network:1,plan:279,mobile_number:'09000000000',plan_amount:'250',Status:'success'}).planAmountKobo,25000);

console.log('TOSY transaction read-only tests passed: list, query, auth header, status normalization, and PII omission.');
