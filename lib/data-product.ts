// Match only explicit category, size and validity. A bonus/night/social bundle
// is not interchangeable with a standard bundle of the same advertised size.
export function dataProductKey(network:string,title:string):string|null{
 const name=title.toUpperCase().replace(/·/g,' ').replace(/\s+/g,' ').trim();
 const match=name.match(/^(?:MTN|AIRTEL|GLO|9MOBILE|T2) (SME|CG|CORPORATE GIFTING|GIFTING) (\d+(?:\.\d+)?)\s*(MB|GB)(?: (MONTHLY|WEEKLY|DAILY))? (\d+)\s*(DAY|DAYS|MONTH|MONTHS|HOUR|HOURS)$/);
 if(!match)return null;
 const [,category,size,unit,period,duration,span]=match;
 const n=Number(duration);
 const days=span.startsWith('MONTH')?30*n:span.startsWith('HOUR')?n/24:n;
 if(period&&days!==({MONTHLY:30,WEEKLY:7,DAILY:1} as const)[period as 'MONTHLY'|'WEEKLY'|'DAILY'])return null;
 return [network,category==='CG'?'CORPORATE GIFTING':category,Number(size),unit,days].join('|');
}
