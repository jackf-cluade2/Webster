import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CookieNotice } from "@/components/CookieNotice";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "Webster's AI agent designs, writes and publishes your business website in minutes, then keeps it fresh every month. For business owners and web developers.";

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
  title: "Webster | Professional business websites, built and updated by AI",
  description,
  icons: { icon: "/brand/webster-mark.svg" },
  openGraph: {
    title: "Webster | A professional website in minutes. Fresh every month.",
    description,
    siteName: "Webster",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <CookieNotice />
      </body>
    </html>
  );
}
