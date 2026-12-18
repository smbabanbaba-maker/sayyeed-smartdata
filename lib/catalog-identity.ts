export type CatalogBranding={brand?:string;country?:string;countryCode?:string;face?:string;logo?:string};
export type CatalogItem=CatalogBranding&{name:string;price:number;currency?:string;planId?:number};
const codes='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const display=new Intl.DisplayNames(['en'],{type:'region'});
const aliases:Record<string,string>={'usa':'US','united states of america':'US','uk':'GB','great britain':'GB','uae':'AE','south korea':'KR','republic of korea':'KR','north korea':'KP','viet nam':'VN','turkey':'TR','czech republic':'CZ','russian federation':'RU','ivory coast':'CI','tanzania':'TZ','hong kong sar':'HK','macau':'MO','brunei darussalam':'BN','swaziland':'SZ','cape verde':'CV','lao pdr':'LA','moldova':'MD','taiwan':'TW'};
const names=new Map(codes.map(c=>[normalize(display.of(c)||c),c]));
export function countryCode(value:unknown):string|undefined{
 if(typeof value!=='string')return;
 const s=value.trim();if(codes.includes(s.toUpperCase()))return s.toUpperCase();
 return aliases[normalize(s)]||names.get(normalize(s));
}
export function countryName(code:string):string{return countryCode(code)?display.of(code.toUpperCase())||code:code}
export function safeLogo(v:unknown):string|undefined{
 if(typeof v!=='string'||v.length>1500)return;
 try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname))return u.href}catch{}
}
const siteMark=(domain:string)=>'https://www.google.com/s2/favicons?domain='+domain+'&sz=128';
const logos:[RegExp,string][]=[
 [/^1-800-?petsupplies(?:\s|$)/i,siteMark('petsupplies.com')],
 [/^123\s*blumenversand(?:\s|$)/i,siteMark('123blumenversand.de')],
 [/^abbonamenti(?:\.it|\s|$)/i,siteMark('abbonamenti.it')],
 [/^abercrombie\s*(?:&|and)\s*fitch(?:\s|$)/i,siteMark('abercrombie.com')],
 [/^ace hardware(?:\s|$)/i,siteMark('acehardware.com')],
 [/^smile(?:\s|$)/i,siteMark('smile.com.ng')],
 [/^waec(?:\s|$)/i,'https://waecinternational.org/timetable/images/logo.png'],
 [/^neco(?:\s|$)/i,siteMark('neco.gov.ng')],
 [/^jamb(?:\s|$)/i,siteMark('jamb.gov.ng')],
 [/^amazon(?:\s|$)/i,'https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg'],
 [/^apple(?:\s|$)/i,'https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg'],
 [/^google play(?:\s|$)/i,'https://upload.wikimedia.org/wikipedia/commons/d/d0/Google_Play_Arrow_logo.svg'],
 [/^steam(?:\s|$)/i,'https://upload.wikimedia.org/wikipedia/commons/8/83/Steam_icon_logo.svg'],
 [/^playstation(?:\s|$)/i,'https://cdn.simpleicons.org/playstation/003791'],
 [/^xbox(?:\s|$)/i,'https://cdn.simpleicons.org/xbox/107C10'],
 [/^adidas(?:\s|$)/i,'https://cdn.simpleicons.org/adidas/000000'],
 [/^nike(?:\s|$)/i,'https://cdn.simpleicons.org/nike/000000'],
 [/^netflix(?:\s|$)/i,'https://cdn.simpleicons.org/netflix/E50914'],
 [/^spotify(?:\s|$)/i,'https://cdn.simpleicons.org/spotify/1DB954'],
 [/^uber(?:\s|$)/i,'https://cdn.simpleicons.org/uber/000000'],
 [/^airbnb(?:\s|$)/i,'https://cdn.simpleicons.org/airbnb/FF5A5F'],
 [/^roblox(?:\s|$)/i,'https://cdn.simpleicons.org/roblox/000000'],
 [/^ebay(?:\s|$)/i,'https://cdn.simpleicons.org/ebay/E53238'],
 [/^walmart(?:\s|$)/i,'https://cdn.simpleicons.org/walmart/0071CE'],
 [/^ikea(?:\s|$)/i,'https://cdn.simpleicons.org/ikea/0058AB'],
 [/^starbucks(?:\s|$)/i,'https://cdn.simpleicons.org/starbucks/006241'],
 [/^twitch(?:\s|$)/i,'https://cdn.simpleicons.org/twitch/9146FF'],
 [/^nintendo(?:\s|$)/i,'https://cdn.simpleicons.org/nintendo/E60012'],
 [/^microsoft(?:\s|$)/i,'https://cdn.simpleicons.org/microsoft/737373'],
 [/^emirates(?:\s|$)/i,'https://cdn.simpleicons.org/emirates/D71921'],
 [/^qatar airways(?:\s|$)/i,'https://cdn.simpleicons.org/qatarairways/5C0632'],
 [/^turkish airlines(?:\s|$)/i,'https://cdn.simpleicons.org/turkishairlines/C70A0C'],
 [/^lufthansa(?:\s|$)/i,'https://cdn.simpleicons.org/lufthansa/05164D'],
 [/^air france(?:\s|$)/i,'https://cdn.simpleicons.org/airfrance/002157'],
 [/^british airways(?:\s|$)/i,'https://cdn.simpleicons.org/britishairways/075AAA'],
 [/^klm(?:\s|$)/i,'https://cdn.simpleicons.org/klm/00A1DE'],
 [/^mtn(?:\s|$)/i,'/logos/networks/mtn.svg'],
 [/^airtel(?:\s|$)/i,'/logos/networks/airtel.svg'],
 [/^glo(?:\s|$)/i,'/logos/networks/glo.svg'],
];
export function knownBrandLogo(name?:string):string|undefined{return name?logos.find(([rule])=>rule.test(name.trim()))?.[1]:undefined}
