import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Space_Grotesk } from "next/font/google";
import "./globals.css";

const hind = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind",
  display: "swap",
});
const space = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-space", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Post Pilot — Rupantorsoft", template: "%s · Post Pilot" },
  description: "Post Pilot — বাংলাদেশি ব্যবসার জন্য AI সোশ্যাল মিডিয়া অটোপাইলট।",
  icons: { icon: "/brand/logo-96.webp" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#060b18", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="bn" className={`${hind.variable} ${space.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
