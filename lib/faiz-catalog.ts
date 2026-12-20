// Operator-supplied Faiz Data Plan IDs and NGN API prices, 2026-12-20.
// This is a dated, read-only price list, not an availability or purchase quote.
// Network labels are confirmed by the table; numeric network IDs are not.
export const FAIZ_CATALOG_AS_OF='2026-12-20';
// Match the existing Tosy catalog's flat N80 retail markup until an operator
// configures a different selling price. No charge is made from this snapshot.
export const FAIZ_SNAPSHOT_MARKUP_NAIRA=80;
type Network='MTN'|'GLO'|'9MOBILE'|'AIRTEL';
type Row=readonly [id:number,network:Network,name:string,validity:string,cost:number];
const rows:readonly Row[]=[
 [148,'MTN','MTN SME 1GB','30 Days',550],
 [149,'MTN','MTN GIFTING 75MB','1 Day',90],
 [151,'MTN','MTN 2.5GB DAILY PLAN','1 Day',748],
 [152,'MTN','MTN 110MB DAILY','1 Day',99],
 [153,'MTN','MTN 200MB SOCIAL','1 Day',120],
 [154,'MTN','MTN 230MB','1 Day',198],
 [155,'MTN','MTN 500MB DAILY','1 Day',349],
 [156,'MTN','MTN 1GB + 1.5MINS DAILY','1 Day',499],
 [157,'MTN','MTN 1.5GB + 100MB YOUTUBE','2 Days',595],
 [158,'MTN','MTN 2GB 2DAYS','2 Days',749],
 [159,'MTN','MTN 3.5GB 1DAY','1 Day',999],
 [160,'MTN','MTN 3.5GB WEEKLY','7 Days',1499],
 [161,'MTN','MTN 6GB WEEKLY','7 Days',2495],
 [162,'MTN','MTN 11GB WEEKLY','7 Days',3500],
 [163,'MTN','MTN 20GB MONTHLY + 2GB','30 Days',7500],
 [164,'MTN','MTN 36GB MONTHLY','30 Days',11000],
 [165,'MTN','MTN 75GB MONTHLY','30 Days',18000],
 [166,'MTN','MTN SME 2GB MONTHLY','30 Days',900],
 [167,'MTN','MTN SME 1GB MONTHLY','30 Days',530],
 [168,'MTN','MTN SME 2GB WEEKLY','7 Days',799],
 [169,'MTN','MTN 1.2GB MONTHLY (SOCIAL)','30 Days',449],
 [188,'MTN','MTN SME2 2.5GB DAILY','1 Day',550],
 [190,'MTN','MTN 1GB +1GB YOUTUBE NIGHT','7 Days',799],
 [191,'MTN','MTN 16GB + (2GB NIGHT) + 10MINS','30 Days',6500],
 [192,'MTN','MTN 10GB + (2GB NIGHT) + 10MINS MONTHLY','30 Days',4499],
 [193,'MTN','MTN 20GB MONTHLY + 2GB NIGHT','30 Days',7500],
 [196,'MTN','MTN SME 1GB WEEKLY','7 Days',399],
 [199,'MTN','MTN SME 3GB WEEKLY','7 Days',1180],
 [200,'MTN','MTN SME 3GB MONTHLY','30 Days',1349],
 [201,'MTN','MTN SME 5GB MONTHLY','30 Days',1950],
 [202,'MTN','5GB MONTHLY','30 Days',1900],
 [204,'MTN','MTN SME 500MB WEEKLY','7 Days',290],
 [205,'MTN','MTN SME 5GB WEEKLY','7 Days',1900],
 [207,'MTN','MTN SPECIAL AWOOF','1 Day',320],
 [208,'MTN','MTN 2.5G SPECIAL AWOOP','1 Day',700],
 [213,'MTN','75MB','1 Day',85],
 [214,'MTN','Special Awoof 1GB','1 Day',225],
 [215,'MTN','MTN SME 10GB MONTHLY 5+5','30 Days',4000],
 [216,'MTN','1GB SME 2','7 Days',420],
 [209,'GLO','GLO CG 1GB WEEKLY','7 Days',350],
 [210,'GLO','GLO CG 1GB DAILY','3 Days',300],
 [211,'GLO','GLO CG 1GB MONTHLY','30 Days',420],
 [182,'9MOBILE','500MB MONTHLY','30 Days',260],
 [183,'9MOBILE','1.5GB MONTHLY','30 Days',740],
 [170,'AIRTEL','AIRTEL 75MB DAILY','1 Day',80],
 [171,'AIRTEL','150MB DAILY','24 Hours',60],
 [173,'AIRTEL','AIRTEL 1GB WEEKLY','7 Days',799],
 [174,'AIRTEL','AIRTEL 5GB WEEKLY','7 Days',1499],
 [175,'AIRTEL','AIRTEL 3GB 2DAYS','2 Days',740],
 [177,'AIRTEL','AIRTEL 6GB WEEKLY','7 Days',2499],
 [181,'AIRTEL','AIRTEL 75MB DAILY','1 Day',80],
 [184,'AIRTEL','AIRTEL 2GB MONTHLY','30 Days',1500],
 [185,'AIRTEL','AIRTEL 60GB MONTHLY','30 Days',15000],
 [186,'AIRTEL','AIRTEL 3GB MONTHLY','30 Days',2000],
 [187,'AIRTEL','AIRTEL CG 350GB','120 Days',60000],
 [203,'AIRTEL','AIRTEL 500MB WEEKLY','7 Days',510],
 [217,'AIRTEL','4GB WEEKLY','7 Days',1550],
 [218,'AIRTEL','Airtel SME 500MB','7 Days',230],
 [219,'AIRTEL','SME 1GB Weekly','7 Days',410],
];
export const faizSnapshotPlans=rows.map(([planId,brand,name,validity,cost])=>({planId,brand,name,validity,cost}));
export function faizSnapshotOffers(){
 return faizSnapshotPlans.map(({planId,brand,name,validity,cost})=>({
  planId,brand,name:(name.toUpperCase().startsWith(brand+' ')?name:brand+' '+name)+' · '+validity,
  price:cost+FAIZ_SNAPSHOT_MARKUP_NAIRA,currency:'NGN' as const
 })).sort((a,b)=>a.brand.localeCompare(b.brand)||a.price-b.price||a.planId-b.planId);
}
