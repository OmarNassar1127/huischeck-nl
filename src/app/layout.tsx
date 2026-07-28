import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { BootSplash } from "@/components/BootSplash";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "huischeck — property due-diligence",
  description:
    "Per-property due-diligence for buying a house in the Netherlands: commute gates, erfpacht, neighbourhood and a scored report.",
  appleWebApp: {
    capable: true,
    title: "huischeck",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f6f8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Bare shell only. The NavBar and the authenticated page frame live in
  // src/app/(app)/layout.tsx; /login renders directly inside this body.
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh">
        {children}
        <BootSplash />
      </body>
    </html>
  );
}
