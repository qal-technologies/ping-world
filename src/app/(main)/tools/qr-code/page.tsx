import { createProductPageMetadata } from "@/lib/seo/metadata";

import QrCodeClient from "./QrCodeClient";

export const metadata = createProductPageMetadata({
  title: "QR Code Generator",
  description: "Create customizable QR codes for links, Wi-Fi, email, SMS and contact details, with export options.",
  path: "/tools/qr-code",
  keywords: ["QR code generator","Wi-Fi QR code","vCard QR code","QR code maker"],
  
});

export default function QrCodePage() {
  return <QrCodeClient />;
}
