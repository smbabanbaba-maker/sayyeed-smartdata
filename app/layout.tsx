import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'EL SAYYEED SUB',description:'Intelligent digital services',icons:{icon:'/sayyeed-icon.svg',apple:'/sayyeed-icon.svg'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}