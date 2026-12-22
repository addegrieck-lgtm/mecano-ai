import { db } from "@/db/db";
import { deriveAesKey, fromB64, pbkdf2Bits, toB64 } from "./crypto";

/**
 * Accès par digicode.
 * - En ligne : le serveur vérifie le code (variable APP_PIN) et ouvre une session.
 * - Hors connexion : l'appareil compare le code à une empreinte locale enregistrée lors du
 *   dernier déverrouillage en ligne réussi. Le code lui-même n'est jamais enregistré.
 */

const VERIFIER_KEY = "lock.verifier";
const SYNC_KEY = "sync.key";
const UNLOCKED = "mi.unlocked";
const VERIFIER_ITERATIONS = 600_000;

interface Verifier {
  salt: string;
  hash: string;
}

export type UnlockResult = { ok: true; offline: boolean } | { ok: false; error: string; code?: string };

export function isUnlockedThisSession(): boolean {
  try {
    return sessionStorage.getItem(UNLOCKED) === "1";
  } catch {
    return false;
  }
}

function markUnlocked() {
  try {
    sessionStorage.setItem(UNLOCKED, "1");
  } catch {
    /* navigation privée : le code sera redemandé */
  }
}

export function lockNow() {
  try {
    sessionStorage.removeItem(UNLOCKED);
  } catch {
    /* rien */
  }
  // Rechargement complet : l'écran digicode s'affiche et aucune donnée ne reste à l'écran.
  window.location.assign("/");
}

async function saveVerifier(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2Bits(pin, salt, VERIFIER_ITERATIONS);
  await db.settings.put({ key: VERIFIER_KEY, value: { salt: toB64(salt), hash: toB64(hash) } satisfies Verifier });
}

async function checkVerifier(pin: string): Promise<boolean | null> {
  const row = await db.settings.get(VERIFIER_KEY);
  if (!row) return null;
  const v = row.value as Verifier;
  const hash = toB64(await pbkdf2Bits(pin, fromB64(v.salt), VERIFIER_ITERATIONS));
  return hash === v.hash;
}

export async function hasLocalVerifier() {
  return !!(await db.settings.get(VERIFIER_KEY));
}

/** Clé de chiffrement de la synchronisation (non exportable), conservée sur l'appareil. */
export async function getSyncKey(): Promise<CryptoKey | null> {
  const row = await db.settings.get(SYNC_KEY);
  return (row?.value as CryptoKey | undefined) ?? null;
}

export async function unlock(pin: string): Promise<UnlockResult> {
  if (!/^\d{4,8}$/.test(pin)) return { ok: false, error: "Saisissez le code à chiffres." };
  let res: Response | null = null;
  try {
    res = await fetch("/api/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
      credentials: "same-origin",
    });
  } catch {
    res = null; // hors connexion
  }
  if (res && res.headers.get("content-type")?.includes("application/json")) {
    const body = (await res.json()) as { ok?: boolean; error?: string; code?: string; salt?: string | null };
    if (res.ok && body.ok) {
      await saveVerifier(pin);
      if (body.salt) await db.settings.put({ key: SYNC_KEY, value: await deriveAesKey(`mi-sync|${pin}`, fromB64(body.salt)) });
      await db.settings.put({ key: "sync.serverAvailable", value: !!body.salt });
      markUnlocked();
      return { ok: true, offline: false };
    }
    return { ok: false, error: body.error ?? "Code refusé.", code: body.code };
  }
  // Serveur injoignable : vérification locale.
  const local = await checkVerifier(pin);
  if (local === null) return { ok: false, error: "Première ouverture sur cet appareil : une connexion Internet est nécessaire pour vérifier le code." };
  if (!local) return { ok: false, error: "Code incorrect." };
  markUnlocked();
  return { ok: true, offline: true };
}
