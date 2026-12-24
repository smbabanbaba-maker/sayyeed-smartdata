import type { Metadata } from 'next';
import './globals.css';
import './service-premium.css';
import './ux-finish.css';
import GlobalRefreshOverlay from './global-refresh-overlay';
export const metadata: Metadata = {metadataBase:new URL('https://elsayyeedsub.com.ng'),alternates:{canonical:'/'},openGraph:{title:'EL SAYYEED SUB',url:'https://elsayyeedsub.com.ng',siteName:'EL SAYYEED SUB'},title:'EL SAYYEED SUB',description:'Intelligent digital services',icons:{icon:'/sayyeed-icon.svg',apple:'/sayyeed-icon.svg'}};
export const viewport = { themeColor: '#350010', colorScheme: 'dark' } as const;
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body><GlobalRefreshOverlay />{children}</body></html>}
