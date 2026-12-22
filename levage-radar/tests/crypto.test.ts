import { describe, expect, it } from "vitest";
import { deriveAesKey, encryptString, decryptString, serializeRecord, deserializeRecord, toB64, fromB64 } from "@/services/crypto";

describe("chiffrement de synchronisation", () => {
  it("chiffre et déchiffre ; une autre clé échoue", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const k1 = await deriveAesKey("mi-sync|000000", salt, 1000);
    const k2 = await deriveAesKey("mi-sync|111111", salt, 1000);
    const payload = await encryptString(k1, "Observation confidentielle");
    expect(payload).not.toContain("confidentielle");
    expect(await decryptString(k1, payload)).toBe("Observation confidentielle");
    await expect(decryptString(k2, payload)).rejects.toBeTruthy();
  });
  it("sérialise les fichiers (Blob) sans perte", async () => {
    const rec = { id: "p", blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" }), caption: "ok" };
    const back = deserializeRecord(await serializeRecord(rec));
    expect(back.caption).toBe("ok");
    const b = back.blob as Blob;
    expect(b.type).toBe("image/jpeg");
    expect([...new Uint8Array(await b.arrayBuffer())]).toEqual([1, 2, 3]);
  });
  it("base64 aller-retour", () => {
    const u = new Uint8Array([0, 255, 128, 7]);
    expect([...fromB64(toB64(u))]).toEqual([...u]);
  });
});
