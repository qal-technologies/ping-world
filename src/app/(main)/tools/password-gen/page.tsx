import { createProductPageMetadata } from "@/lib/seo/metadata";

import PasswordGenClient from "./PasswordGenClient";

export const metadata = createProductPageMetadata({
  title: "Random Password Generator",
  description: "Generate cryptographically secure passwords locally on your device. Configure length and character sets without sending generated secrets to a server.",
  path: "/tools/password-gen",
  keywords: ["password generator","secure password","random password","local password generator"],
  
});

export default function PasswordGeneratorPage() {
  return <PasswordGenClient />;
}
