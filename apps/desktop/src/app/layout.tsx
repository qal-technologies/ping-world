import type { Metadata, Viewport } from "next";
import { PRODUCT } from "@ping-world/config";
import "./globals.css";

export const metadata: Metadata = {
  title: PRODUCT.name,
  description: PRODUCT.description,
  applicationName: PRODUCT.name,
};

export const viewport: Viewport = {
  themeColor: "#020311",
  colorScheme: "dark",
};

export default function DesktopRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
