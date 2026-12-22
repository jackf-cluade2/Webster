import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CookieNotice } from "@/components/CookieNotice";
import { ServiceWorkerRegister } from "@/components/AppInstall";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "Get a professional business website in minutes. Webster's AI agent designs, writes and updates your site every month. Try it free for 3 days.";

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
  title: "Webster: AI-Built Business Websites, Fresh Every Month",
  description,
  icons: { icon: "/brand/webster-mark.svg", apple: "/icons/apple-touch-icon.png" },
  // Added to the Home Screen, Webster opens full-screen with its own icon and no browser bar.
  appleWebApp: { title: "Webster", statusBarStyle: "black" },
  applicationName: "Webster",
  openGraph: {
    title: "Webster | A professional website in minutes. Fresh every month.",
    description,
    siteName: "Webster",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#090D16",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <CookieNotice />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
