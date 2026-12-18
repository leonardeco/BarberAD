import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "BarberAD", template: "%s · BarberAD" },
  description: "Cobro de cortes, comisiones y reportes para tu barbería.",
  metadataBase: new URL((process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")),
  appleWebApp: { capable: true, title: "BarberAD", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
  openGraph: { siteName: "BarberAD", locale: "es_CO", images: [{ url: "/og.png", width: 1200, height: 630 }] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F7FB" },
    { media: "(prefers-color-scheme: dark)", color: "#0A1020" },
  ],
};

// Fija data-theme antes de pintar: elección guardada o, si no hay (o es inválida), el celular.
// Solo lee la clave 'barberad-tema' de localStorage y la valida; sin cookies ni red.
const temaScript = `(function(){var m=matchMedia('(prefers-color-scheme: light)');function g(){try{var t=localStorage.getItem('barberad-tema');return t==='claro'||t==='oscuro'?t:null}catch(e){return null}}try{document.documentElement.dataset.theme=g()||(m.matches?'claro':'oscuro');m.onchange=function(){if(!g()&&!document.documentElement.dataset.themeManual)document.documentElement.dataset.theme=m.matches?'claro':'oscuro'}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: temaScript }} />
      </head>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
