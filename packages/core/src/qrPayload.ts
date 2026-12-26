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

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function normalizePhoneNumber(value: string): string {
  const normalized = requireValue(value, "Phone number").replace(/[\s()-]/g, "");
  if (!/^\+?[0-9*#.,;=]+$/.test(normalized) || !/\d/.test(normalized)) {
    throw new TypeError("Enter a valid phone number.");
  }
  return normalized;
}

function escapeWifiValue(value: string): string {
  return value.replace(/[\\;,:"]/g, (character) => "\\" + character);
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
      return `tel:${normalizePhoneNumber(input.number)}`;
    case "sms": {
      const number = normalizePhoneNumber(input.number);
      return input.message ? `SMSTO:${number}:${input.message}` : `SMSTO:${number}`;
    }
    case "wifi": {
      const ssid = requireValue(input.ssid, "Wi-Fi network name");
      const security = input.security ?? "WPA";
      if (security !== "WPA" && security !== "WEP" && security !== "nopass") {
        throw new TypeError("Unsupported Wi-Fi security type.");
      }
      if (security !== "nopass" && !input.password) throw new TypeError("A password is required for secured Wi-Fi networks.");
      const password = security !== "nopass" && input.password
        ? `P:${escapeWifiValue(input.password)};`
        : "";
      return `WIFI:T:${security};S:${escapeWifiValue(ssid)};${password}H:${input.hidden ? "true" : "false"};;`;
    }
    case "contact": {
      const name = escapeVCardValue(requireValue(input.name, "Contact name"));
      const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${name}`];
      if (input.phone) lines.push(`TEL:${normalizePhoneNumber(input.phone)}`);
      if (input.email) {
        const email = requireValue(input.email, "Contact email");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new TypeError("Enter a valid contact email.");
        }
        lines.push(`EMAIL:${escapeVCardValue(email)}`);
      }
      if (input.organization) lines.push(`ORG:${escapeVCardValue(input.organization)}`);
      if (input.website) {
        const website = new URL(requireValue(input.website, "Contact website"));
        if (website.protocol !== "http:" && website.protocol !== "https:") {
          throw new TypeError("Contact websites must use HTTP or HTTPS.");
        }
        lines.push(`URL:${website.toString()}`);
      }
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
  }
}


export interface BusinessCardQrData {
  website?: string | null;
  email?: string | null;
  name?: string | null;
  company?: string | null;
  phone?: string | null;
}

/** Prefer a real website URL, then a mailto link, then a standards-based vCard. */
export function createBusinessCardQrPayload(data: BusinessCardQrData): string {
  const website = data.website?.trim() ?? "";
  if (website) {
    try {
      const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(website)
        ? website
        : `https://${website}`;
      const parsed = new URL(normalized);
      const isPublicHost = parsed.hostname.includes(".") && !parsed.hostname.endsWith(".");
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        isPublicHost
      ) {
        return createQrPayload({ type: "url", value: parsed.toString() });
      }
    } catch {
      // Continue to a valid email or contact card when the website is incomplete.
    }
  }

  const email = data.email?.trim() ?? "";
  if (email) {
    try {
      return createQrPayload({ type: "email", address: email });
    } catch {
      // Fall through to the contact card.
    }
  }

  const name = data.name?.trim() || data.company?.trim() || "Business contact";
  const contact = {
    type: "contact" as const,
    name,
    organization: data.company?.trim() || undefined,
  };
  try {
    return createQrPayload({
      ...contact,
      phone: data.phone?.trim() || undefined,
    });
  } catch {
    return createQrPayload(contact);
  }
}
