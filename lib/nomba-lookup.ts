type Call=(path:string,body?:object)=>Promise<Response>;
export async function findAccount(call:Call,ref:string,number?:string){
 const path='/accounts/virtual';
 const direct=await call(path+'/'+(number||ref)).catch(()=>null);
 if(direct?.ok)return direct;
 const status=direct?.status||0;
 if([401,403,429].includes(status))return direct;
 const list=await call(path+'/list',{accountRef:ref});
 if(!list.ok)return list.status===404?null:list;
 const payload=await list.json();
 const rows=payload?.data?.results;
 if(payload?.code!=='00'||!Array.isArray(rows))return null;
 if(rows.length===0&&!payload.data.cursor&&!number)return Response.json({missing:true},{status:404});
 if(rows.length!==1||rows[0]?.accountRef!==ref)return null;
 return Response.json({code:'00',data:rows[0]});
}
