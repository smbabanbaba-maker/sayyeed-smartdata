import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { accountDetails, defaultBank, creditPolicy, depositPolicy, publicTierOneLimits, accountTier, fundingEnabled, liveConfigured, profileDetails, verifiedDeposit, verifySignature, verifyWebhook } from '../lib/paystack.ts';

// Synthetic credentials and records. No network or live provider calls.
import { DVA_CONSENT_VERSION, hasEnrollmentConsent } from '../lib/paystack-enrollment.ts';
assert.equal(hasEnrollmentConsent({paystack_dva_consent:DVA_CONSENT_VERSION}),true);
for(const metadata of [null,{}, {paystack_dva_consent:true},{paystack_dva_consent:'old'}]) assert.equal(hasEnrollmentConsent(metadata),false);
assert.equal(defaultBank(['titan-paystack','wema-bank']),'wema-bank');
assert.equal(defaultBank(['titan-paystack']),'titan-paystack');
assert.equal(defaultBank(['unrecognized-bank']),undefined);
const secret = 'synthetic-test-secret';
const raw = JSON.stringify({event:'charge.success', data:{id:1}});
const sig = createHmac('sha512', secret).update(raw).digest('hex');
assert.equal(verifySignature(raw,sig,secret),true);
for (const s of [null,'invalid','a'.repeat(128)]) assert.equal(verifySignature(raw,s,secret),false);
assert.equal(verifySignature(raw+' ',sig,secret),false);
const body = Buffer.from(raw);
const time = 1760270400;
const whsec = 'whsec_synthetic_test';
const currentSig = createHmac('sha512',whsec).update(String(time)+'.').update(body).digest('hex');
const modern = new Headers({'paystack-signature':'t='+time+',v1=whk_test:'+currentSig});
assert.equal(verifyWebhook(body,modern,{PAYSTACK_WEBHOOK_SECRET:whsec},time),true);
assert.equal(verifyWebhook(body,modern,{PAYSTACK_WEBHOOK_SECRET:whsec},time+301),false);
assert.equal(verifyWebhook(Buffer.from(raw+' '),modern,{PAYSTACK_WEBHOOK_SECRET:whsec},time),false);
assert.equal(verifyWebhook(body,modern,{PAYSTACK_WEBHOOK_SECRET:'whsec_other',PAYSTACK_PREVIOUS_WEBHOOK_SECRET:whsec},time),true);
assert.equal(verifyWebhook(body,new Headers({'x-paystack-signature':sig}),{PAYSTACK_SECRET_KEY:secret},time),true);
assert.equal(verifyWebhook(body,new Headers({'x-paystack-signature':sig}),{PAYSTACK_SECRET_KEY:secret,PAYSTACK_WEBHOOK_SECRET:whsec},time),false);
assert.deepEqual(profileDetails('Example Customer','08012345678'),{first_name:'Example',last_name:'Customer',phone:'+2348012345678'});
assert.equal(profileDetails('Example','08012345678'),null);
assert.equal(profileDetails('Example Customer','not-a-phone'),null);
const env={VERCEL_ENV:'production',PAYSTACK_SECRET_KEY:'sk_live_synthetic_test_only',
  PAYSTACK_LIVE_WEBHOOK_ENABLED:'true',PAYSTACK_DVA_ENABLED:'true',PAYSTACK_IDENTITY_MODE:'basic-approved',
  PAYSTACK_OPERATOR_USER_ID:'operator',PAYSTACK_CREDIT_POLICY:'net',PAYSTACK_MAX_DEPOSIT_KOBO:'50000',
  PAYSTACK_DAILY_DEPOSIT_KOBO:'100000'};
assert.equal(liveConfigured(env),true);
assert.equal(fundingEnabled('operator',env),true);
assert.equal(fundingEnabled('other',env),false);
assert.equal(fundingEnabled('operator',{...env,VERCEL_ENV:'preview'}),false);
assert.equal(fundingEnabled('operator',{...env,PAYSTACK_SECRET_KEY:'sk_test_synthetic'}),false);
assert.equal(fundingEnabled('operator',{...env,PAYSTACK_IDENTITY_MODE:'unknown'}),false);
assert.equal(fundingEnabled('operator',{...env,PAYSTACK_IDENTITY_MODE:'basic-pilot'}),true);
assert.equal(fundingEnabled('other',{...env,PAYSTACK_IDENTITY_MODE:'basic-pilot',PAYSTACK_PUBLIC_FUNDING_ENABLED:'true'}),false);
assert.equal(creditPolicy({...env,PAYSTACK_CREDIT_POLICY:''}),null);
assert.equal(accountTier,1);
assert.deepEqual(publicTierOneLimits,{max:1_000_000,daily:5_000_000});
assert.deepEqual(depositPolicy('operator',env),{policy:'net',max:50000,daily:100000});
assert.deepEqual(depositPolicy('other',{...env,PAYSTACK_IDENTITY_MODE:'basic-pilot'}),{policy:'net',max:50000,daily:100000});
assert.deepEqual(depositPolicy('other',{...env,PAYSTACK_PUBLIC_FUNDING_ENABLED:'true'}),{policy:'net',max:1_000_000,daily:5_000_000});
assert.equal(depositPolicy('other',{...env,PAYSTACK_CREDIT_POLICY:''}),null);

const customer={domain:'live',email:'test@example.invalid',customer_code:'CUS_synthetic1',dedicated_account:{
  id:123,active:true,assigned:true,currency:'NGN',account_number:'0123456789',account_name:'TEST CUSTOMER',
  bank:{name:'Wema Bank',slug:'wema-bank'}}};
assert.ok(accountDetails(customer,customer.email,'wema-bank'));
assert.equal(accountDetails(customer,customer.email,'titan-paystack'),null);
assert.equal(accountDetails(customer,'other@example.invalid','wema-bank'),null);
const t={id:123,domain:'live',status:'success',currency:'NGN',reference:'test-reference',amount:10000,fees:100,
  customer:{customer_code:'CUS_synthetic1'},authorization:{channel:'dedicated_nuban',receiver_bank_account_number:'0123456789'}};
assert.deepEqual(verifiedDeposit(t,t),{id:'123',reference:'test-reference',customer:'CUS_synthetic1',account:'0123456789',gross:10000,fee:100});
for (const changed of [{domain:'test'},{currency:'USD'},{amount:10001},{status:'failed'},{fees:10000},
  {customer:{customer_code:'CUS_synthetic2'}},{authorization:{...t.authorization,receiver_bank_account_number:'0000000000'}},
  {authorization:{...t.authorization,channel:'card'}}]) assert.equal(verifiedDeposit(t,{...t,...changed}),null);
console.log('Paystack: signature, configuration guards, profile, account and transaction verification passed.');

const db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';");
for (const f of ['20261211_wallet','20261219_paystack_dva'])
  await db.exec(readFileSync('supabase/migrations/'+f+'.sql','utf8'));
await db.exec("insert into auth.users values('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');"+
"insert into sayyeed_paystack_accounts(user_id,email,bank_slug,consent_at,state,customer_code,dedicated_id,account_number,account_name,bank_name) values ('11111111-1111-1111-1111-111111111111','test@example.invalid','wema-bank',now(),'ready','CUS_synthetic1','123','0123456789','TEST CUSTOMER','Wema Bank'),('22222222-2222-2222-2222-222222222222','other@example.invalid','titan-paystack',now(),'ready','CUS_synthetic2','124','0123456790','OTHER CUSTOMER','Paystack-Titan');set role service_role;");
const credit=async (customer,acct,tx,ref,gross,fee,net,max=50000,daily=60000)=>
  (await db.query('select public.sayyeed_credit_paystack($1,$2,$3,$4,$5,$6,$7,$8,$9) as result',[customer,acct,tx,ref,gross,fee,net,max,daily])).rows[0].result;
const pay=(tx,ref,gross,fee,net)=>credit('CUS_synthetic1','0123456789',tx,ref,gross,fee,net);
assert.equal(await pay('123','test-reference',10000,100,9900),'credited');
assert.equal(await pay('123','test-reference',10000,100,9900),'credited');
assert.equal(await pay('123','test-reference',10000,100,10000),'credited');
assert.equal(await pay('123','test-reference',10001,100,9901),'conflict');
assert.equal(await pay('124','test-reference',10000,100,9900),'conflict');
assert.equal(await credit('CUS_synthetic2','0123456789','125','cross-account',10000,100,9900),'unmapped');
assert.equal(await credit('CUS_synthetic2','0123456790','123','test-reference',10000,100,9900),'conflict');
assert.equal(await pay('125','over-max',50001,100,49901),'review');
assert.equal(await pay('126','valid-next',50000,100,49900),'credited');
assert.equal(await pay('127','over-daily',100,1,99),'review');
assert.equal(await pay('128','invalid-net',10000,100,9000),'invalid');
await db.exec('reset role');
const row=(await db.query('select count(*)::int as entries,sum(amount_kobo)::int as balance from sayyeed_wallet_entries')).rows[0];
assert.deepEqual(row,{entries:2,balance:59800});
assert.equal((await db.query("select count(*)::int as n from sayyeed_paystack_deposits where state='review'")).rows[0].n,2);
assert.equal((await db.query("select has_function_privilege('authenticated','sayyeed_credit_paystack(text,text,text,text,bigint,bigint,bigint,bigint,bigint)','execute') as allowed")).rows[0].allowed,false);
assert.equal((await db.query("select has_table_privilege('authenticated','sayyeed_paystack_accounts','select') as allowed")).rows[0].allowed,false);
assert.equal((await db.query("select has_table_privilege('anon','sayyeed_paystack_deposits','insert') as allowed")).rows[0].allowed,false);
await db.close();
console.log('Paystack SQL: wallet credit, idempotence, mismatched owners, amount limits, review queue, permissions passed.');
