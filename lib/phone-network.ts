// Nigerian numbering allocations: NCC mobile allocation table and national numbering plan.
// Prefixes indicate original allocation, not current operator after number portability.
export type CarrierName = 'MTN'|'Airtel'|'Glo'|'9mobile'|'Vitel';
const prefixes:Record<string,CarrierName>={
 '0703':'MTN',
 '0704':'MTN',
 '0706':'MTN',
 '0707':'MTN',
 '0803':'MTN',
 '0806':'MTN',
 '0810':'MTN',
 '0813':'MTN',
 '0814':'MTN',
 '0816':'MTN',
 '0903':'MTN',
 '0906':'MTN',
 '0913':'MTN',
 '0916':'MTN',
 '0701':'Airtel',
 '0708':'Airtel',
 '0802':'Airtel',
 '0808':'Airtel',
 '0812':'Airtel',
 '0901':'Airtel',
 '0902':'Airtel',
 '0904':'Airtel',
 '0907':'Airtel',
 '0911':'Airtel',
 '0912':'Airtel',
 '0705':'Glo',
 '0805':'Glo',
 '0807':'Glo',
 '0811':'Glo',
 '0815':'Glo',
 '0905':'Glo',
 '0915':'Glo',
 '0809':'9mobile',
 '0817':'9mobile',
 '0818':'9mobile',
 '0908':'9mobile',
 '0909':'9mobile'
};
export function normalizePhone(raw:string):string{
 let value=raw.replace(/[^0-9]/g,'');
 if(value.startsWith('00234'))value='0'+value.slice(5);
 else if(value.startsWith('234'))value='0'+value.slice(3);
 else if(value.length===10&&/^[789]/.test(value))value='0'+value;
 return value.slice(0,11);
}
export function detectCarrier(phone:string):CarrierName|undefined{
 if(phone.startsWith('07120'))return 'Vitel'; // only NCC's Vitel 07120 allocation, not the entire 0712 block
 return prefixes[phone.slice(0,4)];
}
export function validNigerianPhone(value:string){return /^0[789][0-9]{9}$/.test(value)}
