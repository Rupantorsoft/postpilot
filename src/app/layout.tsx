import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Hind_Siliguri, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import { withBase } from "@/lib/base-path";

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
  icons: { icon: withBase("/brand/logo-96.webp") },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#060b18" },
    { media: "(prefers-color-scheme: light)", color: "#f4f7fb" },
  ], width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    // data-theme is changed on the client by the theme toggle.
    <html lang="bn" className={`${hind.variable} ${space.variable}`} data-theme={theme === "system" ? undefined : theme} suppressHydrationWarning>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
