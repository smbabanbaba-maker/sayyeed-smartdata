export const bannerPlacements=['home','services','trade','data'] as const;
export type BannerPlacement=typeof bannerPlacements[number];
export const bannerTargets=['','Home','Services','Data','Airtime','Trade','Wallet','Transactions','Support'] as const;
export type Banner={placement:BannerPlacement;slot:number;title:string;subtitle:string;target:string;image_data:string|null;enabled:boolean;starts_at:string|null;ends_at:string|null;updated_at:string};
export const validPlacement=(v:unknown):v is BannerPlacement=>typeof v==='string'&&(bannerPlacements as readonly string[]).includes(v);
export function bannerLive(b:Banner,now=Date.now()){return b.enabled&&(!b.starts_at||Date.parse(b.starts_at)<=now)&&(!b.ends_at||Date.parse(b.ends_at)>now)}
