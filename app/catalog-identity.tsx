'use client';
import {useState} from 'react';
import type {ReactNode} from 'react';
import {countryCode,countryName,knownBrandLogo,safeLogo,type CatalogBranding} from '../lib/catalog-identity';
function ResilientImage({src,alt,className,fallback}:{src:string;alt:string;className:string;fallback?:ReactNode}){
 const [failed,setFailed]=useState(false);
 return failed?<>{fallback}</>:<img src={src} alt={alt} className={className} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}
export function CatalogLogo({brand,logo,fallback}:{brand?:string;logo?:string;fallback?:ReactNode}){
 const known=knownBrandLogo(brand),src=known?.startsWith('/logos/networks/')?known:safeLogo(logo)||known;
 if(!src)return <>{fallback}</>;
 return <ResilientImage key={src} src={src} alt={(brand||'Provider')+' logo'} className="catalog-logo" fallback={known&&known!==src?<ResilientImage key={known} src={known} alt={(brand||'Provider')+' logo'} className="catalog-logo" fallback={fallback}/>:fallback}/>;
}
export function CatalogCountry({country,countryCode:code}:{country?:string;countryCode?:string}){
 const iso=countryCode(code)||countryCode(country),label=country&&country.length>2?country:(iso?countryName(iso):country||'');
 if(!label)return null;
 return <span className="catalog-country">{iso&&<ResilientImage key={iso} src={'https://flagcdn.com/w80/'+iso.toLowerCase()+'.png'} alt={countryName(iso)+' flag'} className="catalog-flag"/>}<span>{label}</span></span>;
}
export function CatalogIdentity({item,fallback}:{item:CatalogBranding&{name:string};fallback?:ReactNode}){
 return <><CatalogLogo brand={item.brand||item.name} logo={item.logo} fallback={fallback}/><strong className="pc-plan-name">{item.face&&item.brand?item.brand:item.name}</strong><CatalogCountry country={item.country} countryCode={item.countryCode}/>{item.face&&<span className="catalog-face">{item.face}</span>}</>;
}
