import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/antonio";
import "@fontsource-variable/manrope";
import "@fontsource/noto-sans-bengali/bengali-500.css";
import "lenis/dist/lenis.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "JATRA — Bangladesh by rail, coach and air",
  description: "Compare fares and see the journey from your seat before you book.",
};

export const viewport: Viewport = {
  themeColor: "#060608",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-BD">
      <body>{children}</body>
    </html>
  );
}
