'use client';
import {useEffect,useState,useCallback} from 'react';
import {supabase} from './account';
import {bannerPlacements,bannerTargets,bannerLive,type Banner,type BannerPlacement} from '../lib/banners';

const labels:Record<BannerPlacement,string>={home:'Home · below Quick Services',services:'All Services · top',trade:'Trade · slim strip',data:'Data · promotion area'};
const dimensions:Record<BannerPlacement,{width:number;height:number;note:string}>={
 home:{width:1200,height:135,note:'Main home promotion'},
 services:{width:1200,height:105,note:'Services page promotion'},
 trade:{width:1200,height:54,note:'Slim trade strip'},
 data:{width:1200,height:92,note:'Data page promotion'}
};
const blank=(p:BannerPlacement,slot:number):Banner=>({placement:p,slot,title:'',subtitle:'',target:'',image_data:null,enabled:false,starts_at:null,ends_at:null,updated_at:''});
const localDate=(s:string|null)=>{if(!s)return '';const d=new Date(s);if(!Number.isFinite(+d))return '';return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
async function api(place:BannerPlacement,body?:object){const {data:{session}}=await supabase().auth.getSession();if(!session)throw Error('Sign in again');const r=await fetch('/api/admin/banners?placement='+place,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Unavailable');return j}
async function compress(file:File){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Choose JPG, PNG or WebP under 10 MB.');const img=await createImageBitmap(file);try{const scale=Math.min(1,1200/img.width,600/img.height),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing failed');ctx.fillStyle='#292126';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.86,.72,.54,.35]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<=400000)return {data,width:canvas.width,height:canvas.height,originalWidth:img.width,originalHeight:img.height}}throw Error('Image is still too large. Please use a smaller image.')}finally{img.close()}}
export default function AdminBanners(){
 const [place,setPlace]=useState<BannerPlacement>('home'),[items,setItems]=useState<Banner[]>([]),[draft,setDraft]=useState<Banner>(blank('home',1)),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[ready,setReady]=useState(false),[imageInfo,setImageInfo]=useState('');
 const load=useCallback(async()=>{setBusy(true);setReady(false);setNote('');setImageInfo('');try{const x=await api(place);setItems(x.items);setDraft(x.items[0]||blank(place,1));setReady(true)}catch(e){setItems([]);setNote(e instanceof Error?e.message:'Unable to load banners')}finally{setBusy(false)}},[place]);
 useEffect(()=>{void load()},[load]);
 const update=(patch:Partial<Banner>)=>setDraft(d=>({...d,...patch}));
 const select=(slot:number)=>{setDraft(items.find(x=>x.slot===slot)||blank(place,slot));setImageInfo('');setNote('')};
 async function save(action:'save'|'remove'){if(!ready||busy||draft.placement!==place)return;if(action==='remove'&&!window.confirm('Remove this banner permanently?'))return;setBusy(true);setNote('');try{await api(place,{...draft,action});const x=await api(place);setItems(x.items);setDraft(x.items.find((b:Banner)=>b.slot===draft.slot)||blank(place,draft.slot));setImageInfo('');setNote(action==='save'?'Banner saved. The live app will refresh it automatically.':'Banner removed.')}catch(e){setNote(e instanceof Error?e.message:'Could not save banner')}finally{setBusy(false)}}
 const size=dimensions[place];
 return <section className="ao-panel ao-surface ao-banner-manager">
  <div className="ao-head"><div><h3>Banner manager</h3><small>Choose a page, upload your finished design and publish it. No code changes needed.</small></div><button type="button" className="outline" disabled={busy} onClick={load}>Refresh</button></div>
  <label>Where should this banner appear?<select value={place} disabled={busy} onChange={e=>{setReady(false);setPlace(e.target.value as BannerPlacement)}}>{bannerPlacements.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></label>
  <div className="ao-banner-sizecard"><div><span>RECOMMENDED DESIGN SIZE</span><strong>{size.width} × {size.height} px</strong><small>{size.note} · JPG, PNG or WebP</small></div><button type="button" className="outline" onClick={()=>void navigator.clipboard?.writeText(size.width+' × '+size.height+' px')}>Copy size</button></div>
  {note&&<p role="status" className="ao-banner-message">{note}</p>}
  <div className="ao-banner-layout">
   <div className="ao-banner-list"><h4>Your banner slots</h4><small>Select a slot to add a new banner or edit an existing one.</small>{Array.from({length:6},(_,i)=>i+1).map(slot=>{const b=items.find(x=>x.slot===slot);return <div key={slot} className="ao-banner-item" aria-current={draft.slot===slot}><div><strong>{b?.title||'Empty slot '+slot}</strong><small>{b?(bannerLive(b)?'● Live':b.enabled?'Scheduled / expired':'Disabled'):'Available'}</small></div><button type="button" className="outline" disabled={busy||!ready} onClick={()=>select(slot)}>{b?'Edit':'Add banner'}</button></div>})}</div>
   <form className="ao-banner-editor" onSubmit={e=>{e.preventDefault();void save('save')}}>
    <h4>{items.some(b=>b.slot===draft.slot)?'Edit banner':'Create banner'} · slot {draft.slot}</h4>
    <label>Banner title<input required maxLength={80} value={draft.title} placeholder="e.g. Special data offers" onChange={e=>update({title:e.target.value})}/><small>Also used as accessible text if the image cannot load.</small></label>
    <label>Short description (optional)<input maxLength={140} value={draft.subtitle} placeholder="Add a short message" onChange={e=>update({subtitle:e.target.value})}/></label>
    <label>Where should it open when tapped?<select value={draft.target} onChange={e=>update({target:e.target.value})}>{bannerTargets.map(t=><option key={t} value={t}>{t||'No link'}</option>)}</select></label>
    <div className="ao-banner-upload"><label htmlFor="ao-banner-file">Upload banner image</label><input id="ao-banner-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||!ready} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);setNote('Preparing your image…');try{const result=await compress(file);update({image_data:result.data});setImageInfo(file.name+' · Original '+result.originalWidth+' × '+result.originalHeight+' px · Optimized '+result.width+' × '+result.height+' px');setNote('Image uploaded to preview. Press Save banner to publish it.')}catch(err){setNote(err instanceof Error?err.message:'Image could not be prepared')}finally{setBusy(false);e.target.value=''}}}/><small>Choose an image from your phone or computer. Maximum file size: 10 MB. It is automatically optimized before saving.</small></div>
    <div className={'ao-banner-preview ao-banner-preview-'+place}>{draft.image_data?<img src={draft.image_data} alt={draft.title||'Banner preview'}/>:<div><strong>{draft.title||'Your banner preview'}</strong><p>{draft.subtitle||'Your uploaded image will appear here.'}</p></div>}</div>
    {imageInfo&&<small className="ao-banner-imageinfo">{imageInfo}</small>}
    {draft.image_data&&<button type="button" className="outline" disabled={busy} onClick={()=>{update({image_data:null});setImageInfo('')}}>Remove image</button>}
    <small className="ao-banner-tip">Tip: the app adjusts the banner for phones and computers. Keep important words and logos near the centre so they remain visible on smaller screens.</small>
    <label>Show from (optional)<input type="datetime-local" value={localDate(draft.starts_at)} onChange={e=>update({starts_at:e.target.value?new Date(e.target.value).toISOString():null})}/></label>
    <label>Stop showing (optional)<input type="datetime-local" value={localDate(draft.ends_at)} onChange={e=>update({ends_at:e.target.value?new Date(e.target.value).toISOString():null})}/></label>
    <label className="ao-checkbox"><input type="checkbox" checked={draft.enabled} onChange={e=>update({enabled:e.target.checked})}/> Publish this banner</label>
    <div className="ao-presets"><button className="primary" disabled={busy||!ready||!draft.title.trim()}>{busy?'Please wait…':'Save banner'}</button>{items.some(b=>b.slot===draft.slot)&&<button className="outline" type="button" disabled={busy||!ready} onClick={()=>void save('remove')}>Delete banner</button>}</div>
   </form>
  </div>
 </section>
}
