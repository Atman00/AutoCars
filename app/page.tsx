import Script from "next/script";
import {catalogHtml} from "./catalog-html";
export default function Home(){return <><div dangerouslySetInnerHTML={{__html:catalogHtml}}/><Script src="/catalog.js" strategy="afterInteractive"/></>;}
