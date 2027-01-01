import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Newsreader } from "next/font/google";
import { brand } from "@/lib/brand";
import { siteOrigin } from "@/lib/site";
import { smoothScript } from "@/lib/smooth";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin", "latin-ext"] });
const title = Newsreader({ variable: "--font-title", subsets: ["latin", "latin-ext"], axes: ["opsz"] });

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(await siteOrigin()),
    title: { default: `${brand.name}, vanille de Madagascar et épices`, template: `%s | ${brand.name}` },
    description: brand.description,
    applicationName: brand.name,
    appleWebApp: { capable: true, title: brand.name, statusBarStyle: "default" },
    formatDetection: { telephone: false },
    openGraph: { type: "website", locale: "fr_FR", siteName: brand.name },
  };
}

const theme = `(function(){var c;try{c=localStorage.getItem("theme")}catch(e){}if(c?c==="dark":matchMedia("(prefers-color-scheme: dark)").matches){document.documentElement.classList.add("dark");var m=document.querySelector('meta[name="theme-color"]');if(m)m.content="#2a1a11"}})()`;

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${body.variable} ${title.variable}`} suppressHydrationWarning>
      <body>
        {/* Avant le premier affichage : le choix enregistré, sinon celui du téléphone. */}
        <script dangerouslySetInnerHTML={{ __html: theme + ";" + smoothScript }} />
        {children}
      </body>
    </html>
  );
}
