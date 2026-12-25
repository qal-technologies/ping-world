"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const FORMAT = "pingworld-encrypted";
const VERSION = 1;
const KDF_ITERATIONS = 600_000;
const MAX_TEXT_BYTES = 1_000_000;
const AAD = new TextEncoder().encode("pingworld-encryption-v1");

interface EncryptedPayload {
  format: typeof FORMAT;
  version: typeof VERSION;
  cipher: "AES-256-GCM";
  kdf: "PBKDF2-SHA-256";
  iterations: typeof KDF_ITERATIONS;
  salt: string;
  iv: string;
  data: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid encrypted payload.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomBytes(length: number): Uint8Array {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("A secure random-number generator is unavailable in this browser.");
  }
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

function secureRandomString(length: number): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-_";
  const ceiling = 256 - (256 % alphabet.length);
  let output = "";
  while (output.length < length) {
    const bytes = randomBytes(Math.max(16, (length - output.length) * 2));
    for (const byte of bytes) {
      if (byte >= ceiling) continue;
      output += alphabet[byte % alphabet.length];
      if (output.length === length) break;
    }
  }
  return output;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto is unavailable. Open Ping World in a secure browser context.");
  }
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: KDF_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function parsePayload(input: string): EncryptedPayload {
  const normalized = input.trim().replace(/^PWENC1\./, "");
  if (!normalized || normalized.length > 2_000_000) {
    throw new Error("The encrypted payload is empty or too large.");
  }
  const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(normalized))) as Partial<EncryptedPayload>;
  if (
    parsed.format !== FORMAT ||
    parsed.version !== VERSION ||
    parsed.cipher !== "AES-256-GCM" ||
    parsed.kdf !== "PBKDF2-SHA-256" ||
    parsed.iterations !== KDF_ITERATIONS ||
    typeof parsed.salt !== "string" ||
    typeof parsed.iv !== "string" ||
    typeof parsed.data !== "string"
  ) {
    throw new Error("This payload format is not supported.");
  }
  const salt = fromBase64Url(parsed.salt);
  const iv = fromBase64Url(parsed.iv);
  const data = fromBase64Url(parsed.data);
  if (salt.length !== 16 || iv.length !== 12 || data.length < 16 || data.length > MAX_TEXT_BYTES + 32) {
    throw new Error("The encrypted payload is malformed.");
  }
  return parsed as EncryptedPayload;
}

async function encryptText(plainText: string, password: string): Promise<string> {
  const plaintext = new TextEncoder().encode(plainText);
  if (plaintext.byteLength > MAX_TEXT_BYTES) throw new Error("Text is too large to encrypt in this workspace.");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(password, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: AAD, tagLength: 128 },
    key,
    plaintext,
  );
  const payload: EncryptedPayload = {
    format: FORMAT,
    version: VERSION,
    cipher: "AES-256-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations: KDF_ITERATIONS,
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(encrypted)),
  };
  return `PWENC1.${toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))}`;
}

async function decryptText(input: string, password: string): Promise<string> {
  const payload = parsePayload(input);
  const salt = fromBase64Url(payload.salt);
  const iv = fromBase64Url(payload.iv);
  const encrypted = fromBase64Url(payload.data);
  const key = await deriveAesKey(password, salt);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: AAD, tagLength: 128 },
    key,
    encrypted,
  );
  return new TextDecoder("utf-8", { fatal: true }).decode(plaintext);
}

export default function EncryptionDecryptionPage() {
  const searchParams = useSearchParams();
  const [mobileTab, setMobileTab] = useState<"encrypt" | "decrypt">("encrypt");
  const [plainText, setPlainText] = useState("");
  const [encryptKey, setEncryptKey] = useState("");
  const [cipherText, setCipherText] = useState("");
  const [decryptInput, setDecryptInput] = useState("");
  const [decryptKey, setDecryptKey] = useState("");
  const [decryptedText, setDecryptedText] = useState("");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [decryptError, setDecryptError] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [legacyLinkWarning, setLegacyLinkWarning] = useState(false);

  useEffect(() => {
    const sharedPayload = searchParams.get("data");
    if (!sharedPayload) return;
    setDecryptInput(sharedPayload);
    setMobileTab("decrypt");
    if (searchParams.has("key")) {
      // Old links embedded an obfuscated password and used non-cryptographic XOR.
      // Never auto-trust or execute that legacy format.
      setLegacyLinkWarning(true);
    }
  }, [searchParams]);

  const generatePasskey = () => {
    try {
      setEncryptKey(secureRandomString(24));
      toast.success("A random passphrase has been generated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Secure random generation failed.");
    }
  };

  const handleEncrypt = async () => {
    if (!plainText) return toast.error("Enter text to encrypt.");
    if (!encryptKey) return toast.error("Enter or generate a passphrase.");
    setIsEncrypting(true);
    setCipherText("");
    try {
      const result = await encryptText(plainText, encryptKey);
      setCipherText(result);
      toast.success("Encrypted with AES-256-GCM.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Encryption failed.");
    } finally {
      setIsEncrypting(false);
    }
  };

  const handleDecrypt = async () => {
    if (!decryptInput.trim()) return toast.error("Paste an encrypted payload first.");
    if (!decryptKey) return toast.error("Enter the passphrase used to encrypt this payload.");
    setIsDecrypting(true);
    setDecryptError(false);
    setDecryptedText("");
    try {
      const result = await decryptText(decryptInput, decryptKey);
      setDecryptedText(result);
      setLegacyLinkWarning(false);
      toast.success("Payload authenticated and decrypted.");
    } catch {
      setDecryptError(true);
      toast.error("Could not decrypt. Check the passphrase and payload.");
    } finally {
      setIsDecrypting(false);
    }
  };

  const copyCipherText = async () => {
    if (!cipherText) return;
    try {
      await navigator.clipboard.writeText(cipherText);
      setIsCopied(true);
      toast.success("Encrypted payload copied.");
    } catch {
      toast.error("Clipboard access was unavailable. Select and copy the payload manually.");
    }
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-10 max-w-5xl min-h-[calc(100vh-64px)] pb-16">
      <div className="mb-7">
        <div className="badge mb-3"><Lock className="h-3.5 w-3.5" /> Security</div>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display leading-tight">
          Secure <span className="gradient-text">Encryption.</span>
        </h1>
        <p className="mt-2 text-sm text-pw-muted max-w-2xl">
          Encrypt text locally with authenticated AES-256-GCM. Your passphrase is never included in the payload or a share link.
        </p>
      </div>

      <div className="flex md:hidden p-1 bg-white/5 border border-white/10 rounded-full mb-5">
        <button onClick={() => setMobileTab("encrypt")} className={cn("flex-1 py-2.5 text-xs font-bold rounded-full", mobileTab === "encrypt" ? "bg-pw-primary text-white" : "text-pw-muted")}>Encrypt</button>
        <button onClick={() => setMobileTab("decrypt")} className={cn("flex-1 py-2.5 text-xs font-bold rounded-full", mobileTab === "decrypt" ? "bg-pw-primary text-white" : "text-pw-muted")}>Decrypt</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <Card className={cn("bg-transparent ring-0 sm:ring-1 p-4 sm:p-5 space-y-4", mobileTab === "encrypt" ? "block" : "hidden md:block")}>
          <h2 className="text-base font-bold flex items-center gap-2"><Lock className="h-4 w-4 text-pw-primary" /> Encrypt text</h2>
          <div>
            <label className="text-xs font-semibold text-pw-muted block mb-1.5">Plain text</label>
            <textarea value={plainText} onChange={(event) => setPlainText(event.target.value)} maxLength={1_000_000} placeholder="Enter the text you want to protect..." className="w-full min-h-36 bg-white/5 border border-white/10 rounded-xl p-3 text-sm focus:border-pw-primary focus:outline-none resize-y" />
            <p className="text-[11px] text-pw-muted mt-1">{plainText.length.toLocaleString()} characters · processed on this device</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-pw-muted block mb-1.5">Passphrase</label>
            <div className="flex gap-2">
              <Input type="password" autoComplete="new-password" value={encryptKey} onChange={(event) => setEncryptKey(event.target.value)} placeholder="Use a long, unique passphrase" className="bg-white/5 border-white/10 h-10" />
              <Button onClick={generatePasskey} variant="outline" title="Generate a secure passphrase" className="h-10 shrink-0 border-white/10 gap-1.5"><RefreshCw className="h-4 w-4" /> Generate</Button>
            </div>
            <p className="text-[11px] text-pw-muted mt-1">Use a passphrase you can store safely. Ping World cannot recover it.</p>
          </div>
          <Button onClick={handleEncrypt} disabled={!plainText || !encryptKey || isEncrypting} className="w-full btn-primary h-11">
            <KeyRound className="h-4 w-4 mr-2" /> {isEncrypting ? "Encrypting…" : "Encrypt with AES-256-GCM"}
          </Button>
          {cipherText && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] text-pw-muted font-bold uppercase tracking-wider">Authenticated encrypted payload</label>
                <Button onClick={copyCipherText} variant="outline" className="h-8 px-2 border-white/10">
                  {isCopied ? <Check className="h-4 w-4 text-pw-success" /> : <Copy className="h-4 w-4" />}
                  <span className="ml-1 text-xs">{isCopied ? "Copied" : "Copy"}</span>
                </Button>
              </div>
              <textarea readOnly value={cipherText} className="w-full min-h-24 bg-black/30 border border-white/10 rounded-lg p-3 text-[11px] font-mono break-all" />
              <p className="text-[11px] text-pw-muted">Share this payload separately from your passphrase. Do not send both through the same channel.</p>
            </div>
          )}
        </Card>

        <Card className={cn("bg-transparent ring-0 sm:ring-1 p-4 sm:p-5 space-y-4", mobileTab === "decrypt" ? "block" : "hidden md:block")}>
          <h2 className="text-base font-bold flex items-center gap-2"><Unlock className="h-4 w-4 text-pw-secondary" /> Decrypt text</h2>
          {legacyLinkWarning && (
            <div className="rounded-lg border border-pw-warning/30 bg-pw-warning/10 p-3 text-xs text-pw-muted">
              This old link contains a legacy format that used reversible obfuscation rather than real encryption. Its embedded key is ignored. Do not use that legacy format to protect sensitive information.
            </div>
          )}
          <div>
            <label className="text-xs font-semibold text-pw-muted block mb-1.5">Encrypted payload</label>
            <textarea value={decryptInput} onChange={(event) => { setDecryptInput(event.target.value); setLegacyLinkWarning(false); }} placeholder="Paste a PWENC1 encrypted payload..." className="w-full min-h-36 bg-white/5 border border-white/10 rounded-xl p-3 text-sm font-mono focus:border-pw-primary focus:outline-none resize-y" />
          </div>
          <div>
            <label className="text-xs font-semibold text-pw-muted block mb-1.5">Passphrase</label>
            <Input type="password" autoComplete="current-password" value={decryptKey} onChange={(event) => setDecryptKey(event.target.value)} placeholder="Enter the original passphrase" className="bg-white/5 border-white/10 h-10" />
          </div>
          <Button onClick={handleDecrypt} disabled={!decryptInput || !decryptKey || isDecrypting} className="w-full btn-primary h-11">
            <Unlock className="h-4 w-4 mr-2" /> {isDecrypting ? "Decrypting…" : "Decrypt & verify"}
          </Button>
          {decryptedText && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <label className="text-[10px] text-pw-success font-bold uppercase flex items-center gap-1.5 tracking-wider"><ShieldCheck className="h-4 w-4" /> Authenticated plaintext</label>
              <textarea readOnly value={decryptedText} className="w-full min-h-28 bg-pw-success/5 border border-pw-success/20 rounded-xl p-3 text-sm whitespace-pre-wrap" />
            </div>
          )}
          {decryptError && (
            <div className="rounded-lg border border-pw-danger/20 bg-pw-danger/5 p-3 text-xs text-pw-muted flex gap-2">
              <ShieldAlert className="h-4 w-4 text-pw-danger shrink-0" /> The payload could not be authenticated. Check the passphrase or confirm the payload was copied completely.
            </div>
          )}
        </Card>
      </div>
      <p className="text-[11px] text-pw-muted mt-5 leading-relaxed">
        Security note: AES-GCM authenticates encrypted content and detects tampering. Encryption cannot protect text already visible on an unlocked device, and losing the passphrase means the data cannot be recovered.
      </p>
    </div>
  );
}
