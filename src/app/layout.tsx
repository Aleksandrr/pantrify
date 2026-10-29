import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { getLocale } from "@/i18n/server";
import { normalizePublicAppUrl } from "@/lib/app-url";
import { parseAccent } from "@/lib/accent";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-sans-app",
  display: "swap",
});

const metadataBase = new URL("http://localhost:3000");

/**
 * generateMetadata (iteration #54): metadataBase must be an absolute URL to
 * resolve the relative og/twitter images (`/og-image.png`) — without it
 * Next.js warns on every render and falls back to localhost. The real origin
 * is the runtime PUBLIC_APP_URL (same value QR labels use, iteration #48);
 * localhost stays the explicit fallback for local dev.
 */
export async function generateMetadata(): Promise<Metadata> {
  const appUrl = normalizePublicAppUrl(process.env.PUBLIC_APP_URL);
  return {
    metadataBase: appUrl ? new URL(appUrl) : metadataBase,
    title: {
      default: "Кладовая",
      template: "%s · Кладовая",
    },
    description: "Домашний склад под контролем — PWA-фронтенд для Grocy",
    applicationName: "Кладовая",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "Кладовая",
      startupImage: [
        {
          url: "/icons/splash-2048x2732.png",
          media:
            "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
        },
        {
          url: "/icons/splash-1290x2796.png",
          media:
            "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
        },
        {
          url: "/icons/splash-1170x2532.png",
          media:
            "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
        },
      ],
    },
    icons: {
      icon: [
        { url: "/icons/favicon-96.png", sizes: "96x96", type: "image/png" },
        { url: "/icons/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    openGraph: {
      title: "Кладовая",
      description: "Домашний склад под контролем — PWA-фронтенд для Grocy",
      images: [{ url: "/og-image.png", width: 1200, height: 630, type: "image/png" }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Кладовая",
      description: "Домашний склад под контролем — PWA-фронтенд для Grocy",
      images: ["/og-image.png"],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6F2" },
    { media: "(prefers-color-scheme: dark)", color: "#1A1A18" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const accent = parseAccent((await cookies()).get("kladovaya-accent")?.value);
  return (
    <html lang={locale} data-accent={accent} suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased bg-background text-foreground`}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
