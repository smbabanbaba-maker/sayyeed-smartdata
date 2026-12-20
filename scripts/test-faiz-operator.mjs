import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite();
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key)');
await db.exec(fs.readFileSync(process.argv[2]||'supabase/migrations/20261220112659_sayyeed_faiz_operator_pilots.sql','utf8'));
const uid='11111111-1111-1111-1111-111111111111';
await db.exec("insert into auth.users values ('"+uid+"');set role service_role");
const v=async sql=>(await db.query('select '+sql+' as result')).rows[0].result;
for(let i=0;i<10;i++)assert.equal(await v("sayyeed_faiz_claim_lookup('"+uid+"')"),true);
assert.equal(await v("sayyeed_faiz_claim_lookup('"+uid+"')"),false);
await db.exec("update sayyeed_faiz_operator_lookup set bucket=bucket-interval '1 hour'");
assert.equal(await v("sayyeed_faiz_claim_lookup('"+uid+"')"),true);
const claim="insert into sayyeed_faiz_operator_pilots(user_id,kind,amount_kobo,fee_kobo) values ('"+uid+"','nin',0,3000)";
await db.exec(claim);
await assert.rejects(db.exec(claim));
await db.exec("reset role");
for(const role of ['anon','authenticated']){
 assert.equal(await v("has_table_privilege('"+role+"','sayyeed_faiz_operator_pilots','select')"),false);
 assert.equal(await v("has_table_privilege('"+role+"','sayyeed_faiz_operator_lookup','insert')"),false);
 assert.equal(await v("has_function_privilege('"+role+"','sayyeed_faiz_claim_lookup(uuid)','execute')"),false);
}
console.log('Owner pilot quota, duplicate prevention, and permissions passed.');
await db.close();
