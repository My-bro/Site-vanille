import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import { brand } from "@/lib/brand";
import { siteOrigin } from "@/lib/site";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin", "latin-ext"] });
// « Gousse », dessinée pour la boutique par scripts/police.py.
const title = localFont({ variable: "--font-title", src: "../fonts/gousse.woff2", weight: "400", fallback: ["Georgia", "serif"] });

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

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${body.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
