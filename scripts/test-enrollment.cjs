const ts=require('typescript'),assert=require('node:assert/strict');
const src=require('fs').readFileSync('app/api/nomba/funding/route.ts','utf8');
const routes={};let claimed=false,calls=0,saved=false;
const db={auth:{getUser:async()=>({data:{user:{id:'abc'}}})},from(table){return {
 select(){return this},eq(){return this},maybeSingle(){return {data:table.endsWith('requests')?(claimed?{}:null):(saved?{account_number:'0123456789'}:null)}},
 insert(){if(table.endsWith('requests'))claimed=true;else saved=true;return {}}
}}};
const result=()=>Response.json({code:'00',data:{accountRef:'es-abc',bankAccountNumber:'0123456789',currency:'NGN',bankName:'Test',bankAccountName:'Test',expired:false}});
const lib={enabled:()=>true,admin:()=>db,provider:async()=>async()=>{calls++;return result()},findAccount:async()=>result()};
new Function('exports','require',ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(routes,()=>lib);
(async()=>{
const req=new Request('https://example.invalid',{headers:{authorization:'Bearer mock'}});
assert.equal((await (await routes.GET(req)).json()).missing,true);
assert.equal(calls,0);
assert.equal((await (await routes.POST(req)).json()).number,'0123456789');
await routes.POST(req);await routes.GET(req);
assert.equal(calls,1);assert(saved&&claimed);
console.log('First visit, explicit creation and duplicate prevention passed');
})();
