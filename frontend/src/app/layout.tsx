import type { Metadata } from "next";
import { Document } from "@/components/ui/document";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ripplesight",
  description: "本机热点监测工作台",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Document>{children}</Document>;
}
