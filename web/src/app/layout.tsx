import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RecoChar1 — Optical Document, Formula & QR Recognition",
  description:
    "Custom-trained YOLO11 computer vision system recognizing handwritten notes, mathematical formulas, printed pages, receipts, and QR codes into structured Markdown and LaTeX.",
};

export const viewport: Viewport = {
  themeColor: "#111111",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={hanken.variable}>
      <body>{children}</body>
    </html>
  );
}
