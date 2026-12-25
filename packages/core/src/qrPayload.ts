export type QrPayloadInput =
  | { type: "text" | "url"; value: string }
  | { type: "email"; address: string; subject?: string; body?: string }
  | { type: "phone"; number: string }
  | { type: "sms"; number: string; message?: string }
  | { type: "wifi"; ssid: string; password?: string; security?: "WPA" | "WEP" | "nopass"; hidden?: boolean }
  | { type: "contact"; name: string; phone?: string; email?: string; organization?: string; website?: string };

function requireValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new TypeError(`${label} is required.`);
  return normalized;
}

function escapeWifiValue(value: string): string {
  return value.replace(/[\\;,:"]/g, (character) => `\\${character}`);
}

/** Build standards-based QR payload text independently of any QR rendering library. */
export function createQrPayload(input: QrPayloadInput): string {
  switch (input.type) {
    case "text":
      return input.value;
    case "url": {
      const value = requireValue(input.value, "URL");
      const url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:" && url.protocol !== "mailto:") {
        throw new TypeError("Only HTTP, HTTPS and mailto URLs are supported.");
      }
      return url.toString();
    }
    case "email": {
      const address = requireValue(input.address, "Email address");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new TypeError("Enter a valid email address.");
      const params = new URLSearchParams();
      if (input.subject) params.set("subject", input.subject);
      if (input.body) params.set("body", input.body);
      const query = params.toString();
      return `mailto:${address}${query ? `?${query}` : ""}`;
    }
    case "phone":
      return `tel:${requireValue(input.number, "Phone number").replace(/[\s()-]/g, "")}`;
    case "sms": {
      const number = requireValue(input.number, "Phone number").replace(/[\s()-]/g, "");
      return input.message ? `SMSTO:${number}:${input.message}` : `SMSTO:${number}`;
    }
    case "wifi": {
      const ssid = requireValue(input.ssid, "Wi-Fi network name");
      const security = input.security ?? "WPA";
      if (security !== "nopass" && !input.password) throw new TypeError("A password is required for secured Wi-Fi networks.");
      const password = input.password ? `P:${escapeWifiValue(input.password)};` : "";
      return `WIFI:T:${security};S:${escapeWifiValue(ssid)};${password}H:${input.hidden ? "true" : "false"};;`;
    }
    case "contact": {
      const name = requireValue(input.name, "Contact name");
      const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${name.replace(/[\r\n]/g, " ")}`];
      if (input.phone) lines.push(`TEL:${input.phone.replace(/[\r\n]/g, "")}`);
      if (input.email) lines.push(`EMAIL:${input.email.replace(/[\r\n]/g, "")}`);
      if (input.organization) lines.push(`ORG:${input.organization.replace(/[\r\n]/g, " ")}`);
      if (input.website) lines.push(`URL:${input.website.replace(/[\r\n]/g, "")}`);
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
  }
}
