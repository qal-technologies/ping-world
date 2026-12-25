import { createProductPageMetadata } from "@/lib/seo/metadata";

import { Suspense } from "react";
import EncryptionClient from "./EncryptionClient";

export const metadata = createProductPageMetadata({
  title: "Encryption & Decryption",
  description: "Encrypt and decrypt text locally using modern authenticated cryptography. Review algorithm choices and key-handling guidance before protecting important data.",
  path: "/tools/encryption",
  keywords: ["AES encryption","text encryption","decrypt text","browser cryptography"],
  
});

export default function EncryptionPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-6 py-24 text-center text-pw-muted">Loading Encryption Suite...</div>}>
      <EncryptionClient />
    </Suspense>
  );
}
