import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Entirely synthetic ledger/provider data. No provider requests or live wallet.
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';");
const migrations=[
 '20261211_wallet.sql',
 '20261213_checkout.sql',
 '20261221180000_alrahuz_guarded_checkout.sql',
 '20261227120000_alrahuz_verified_data_orders.sql',
 '20261227150000_alrahuz_early_webhook_queue.sql',
 '20261227235000_alrahuz_idempotent_retry.sql',
 '20261228001000_alrahuz_webhook_customer_ref.sql',
 '20261228010000_alrahuz_confirmed_400_refunds.sql',
 '20261228020000_alrahuz_verified_failed_refunds.sql'
];
for(const name of migrations)await db.exec(fs.readFileSync('supabase/migrations/'+name,'utf8'));
await db.exec('grant select on all tables in schema public to service_role;');
const user='11111111-1111-4111-8111-111111111111';
const failed='22222222-2222-4222-8222-222222222222';
const uncertain='33333333-3333-4333-8333-333333333333';
const success='44444444-4444-4444-8444-444444444444';
await db.exec(`insert into auth.users values ('${user}');
insert into sayyeed_pins(uid,digest) values ('${user}','test-digest');
insert into sayyeed_wallet_entries(user_id,reference,description,amount_kobo)
values ('${user}','seed-fund','Synthetic test funding',100000);
set role service_role;`);
const value=async(sql,params=[]) => (await db.query('select '+sql+' as value',params)).rows[0].value;
const reserve=async(ref)=>value('sayyeed_alrahuz_reserve($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[
 user,ref,'test-digest','Data','0801234'+ref.slice(-4),'MTN',1,1050,1000,10000,1
]);
assert.equal(await reserve(failed),'reserved');
// A confirmed provider rejection with HTTP 400 refunds once.
assert.equal(await value('sayyeed_alrahuz_fail($1,$2,$3)',[failed,400,'Plan rejected: synthetic validation error']),'refunded');
assert.equal(await value('sayyeed_alrahuz_fail($1,$2,$3)',[failed,400,'duplicate delivery']),'refunded');
assert.equal(await value('(select count(*)::int from sayyeed_wallet_entries where reference=$1)',['refund:'+failed]),1);
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[failed]),'refunded');
assert.equal(await value('(select provider_http_status from sayyeed_alrahuz_orders where order_ref=$1)',[failed]),400);
assert.equal(await value('(select provider_error from sayyeed_alrahuz_orders where order_ref=$1)',[failed]),'Plan rejected: synthetic validation error');

// Timeouts/5xx and non-400 outcomes remain pending and never refund.
await db.exec(`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='${failed}';`);
assert.equal(await reserve(uncertain),'reserved');
assert.equal(await value('sayyeed_alrahuz_fail($1,$2,$3)',[uncertain,502,'gateway timeout']),'pending');
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[uncertain]),'pending');
assert.equal(await value('(select count(*)::int from sayyeed_wallet_entries where reference=$1)',['refund:'+uncertain]),0);

// Verified success settles once; repeated provider/webhook delivery is harmless.
await db.exec(`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='${uncertain}';`);
await db.exec(`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='${uncertain}';`);
assert.equal(await reserve(success),'reserved');
assert.equal(await value('sayyeed_alrahuz_record($1,$2,$3,$4)',[success,'SYNTHETIC-IDENT',12345,true]),'success');
assert.equal(await value('sayyeed_alrahuz_record($1,$2,$3,$4)',[success,'SYNTHETIC-IDENT',12345,true]),'success');
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[success]),'success');
assert.equal(await value('(select count(*)::int from sayyeed_wallet_entries where reference=$1)',['refund:'+success]),0);

// HTTP 201 with an exact, independently verified ALRAHUZ failed order refunds once.
const verifiedFailed='55555555-5555-4555-8555-555555555555';
await db.exec(\`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='\${success}';\`);
assert.equal(await reserve(verifiedFailed),'reserved');
const verifiedPhone='0801234'+verifiedFailed.slice(-4);
const verifiedArgs=[verifiedFailed,201,'failed',54321,'SYNTHETIC-FAILED-IDENT',verifiedFailed,1,1,verifiedPhone,1000,'Insufficient balance in bucket'];
assert.equal(await value('sayyeed_alrahuz_fail_verified($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',verifiedArgs),'refunded');
assert.equal(await value('sayyeed_alrahuz_fail_verified($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',verifiedArgs),'refunded');
assert.equal(await value('(select count(*)::int from sayyeed_wallet_entries where reference=$1)',['refund:'+verifiedFailed]),1);
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[verifiedFailed]),'refunded');
assert.equal(await value('(select provider_http_status from sayyeed_alrahuz_orders where order_ref=$1)',[verifiedFailed]),201);

// A mismatched phone/amount/order identity must remain pending and never refund.
const mismatch='66666666-6666-4666-8666-666666666666';
await db.exec(\`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='\${verifiedFailed}';\`);
assert.equal(await reserve(mismatch),'reserved');
const mismatchArgs=[mismatch,201,'failed',54322,'SYNTHETIC-MISMATCH',mismatch,1,1,'08000000000',1000,'failed'];
assert.equal(await value('sayyeed_alrahuz_fail_verified($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',mismatchArgs),'pending');
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[mismatch]),'pending');
assert.equal(await value('(select count(*)::int from sayyeed_wallet_entries where reference=$1)',['refund:'+mismatch]),0);
await db.exec(\`update sayyeed_alrahuz_orders set created_at=now()-interval '2 minutes' where order_ref='\${mismatch}';\`);

// Duplicate webhook ident is idempotent at the event-table boundary too.
await db.exec(`insert into sayyeed_alrahuz_webhook_events(ident,mobile_number,amount_kobo,status_hint,customer_ref)
values ('SYNTHETIC-HOOK','08012345678',100000,'review','${success}')
on conflict(ident) do update set received_at=now();
insert into sayyeed_alrahuz_webhook_events(ident,mobile_number,amount_kobo,status_hint,customer_ref)
values ('SYNTHETIC-HOOK','08012345678',100000,'success','${success}')
on conflict(ident) do update set received_at=now();`);
assert.equal(await value("(select count(*)::int from sayyeed_alrahuz_webhook_events where ident='SYNTHETIC-HOOK')"),1);
assert.equal(await value('(select state from sayyeed_orders where ref=$1)',[success]),'success');
await db.close();
console.log('ALRAHUZ synthetic settlement tests: confirmed 400 refund, verified HTTP 201 failed refund, duplicate refund, identity mismatch protection, timeout/502 pending, verified success and duplicate webhook passed.');
