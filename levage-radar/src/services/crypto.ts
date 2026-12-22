/** Chiffrement local (WebCrypto) : PBKDF2-SHA256 pour la dérivation, AES-GCM pour les données. */

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function pbkdf2Bits(secret: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, 256);
}

export async function deriveAesKey(secret: string, salt: Uint8Array, iterations = 310_000): Promise<CryptoKey> {
  const bits = await pbkdf2Bits(secret, salt, iterations);
  return crypto.subtle.importKey("raw", bits, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptString(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text));
  return `${toB64(iv)}.${toB64(ct)}`;
}

export async function decryptString(key: CryptoKey, payload: string): Promise<string> {
  const [iv, ct] = payload.split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, key, fromB64(ct));
  return dec.decode(pt);
}

// --- Sérialisation des enregistrements contenant des fichiers (photos, PDF) ---

interface BlobMarker {
  __blob: string;
  type: string;
}

export async function serializeRecord(rec: Record<string, unknown>): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (v instanceof Blob) out[k] = { __blob: toB64(await v.arrayBuffer()), type: v.type } satisfies BlobMarker;
    else out[k] = v;
  }
  return JSON.stringify(out);
}

export function deserializeRecord(json: string): Record<string, unknown> {
  const obj = JSON.parse(json) as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === "object" && "__blob" in (v as object)) {
      const m = v as BlobMarker;
      obj[k] = new Blob([fromB64(m.__blob) as BlobPart], { type: m.type });
    }
  }
  return obj;
}
