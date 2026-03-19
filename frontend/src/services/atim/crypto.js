/**
 * ─── Cifrado AES-256-CBC para payload (doble capa) ───
 *
 * Cifra un archivo (ArrayBuffer / Blob) antes de enviarlo a ATIM,
 * de modo que aunque el canal TLS se comprometa, el DICOM sigue protegido.
 *
 * Formato del blob cifrado:
 *   [ IV (16 bytes) ][ ciphertext (N bytes) ]
 *
 * Usa la Web Crypto API nativa del navegador (sin dependencias externas).
 * Requiere que la clave AES de 32 bytes coincida con la configurada en ATIM.
 */

import config from "./config.js";

// ─── Helpers ───

/**
 * Convierte la clave de texto a un CryptoKey de AES-256-CBC.
 * @returns {Promise<CryptoKey>}
 */
async function getAESKey(mode = "compat") {
  const passphraseBytes = new TextEncoder().encode(config.aesKey || "");
  let keyBytes;

  if (mode === "sha256") {
    const digest = await crypto.subtle.digest("SHA-256", passphraseBytes);
    keyBytes = new Uint8Array(digest);
  } else if ([16, 24, 32].includes(passphraseBytes.byteLength)) {
    keyBytes = passphraseBytes;
  } else {
    // Modo compat: truncar a 32 y rellenar con 0x00 si falta longitud.
    // Este comportamiento es comun cuando se usa una passphrase textual.
    keyBytes = new Uint8Array(32);
    keyBytes.set(passphraseBytes.slice(0, 32));
  }

  return crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-CBC" },
    false,
    ["encrypt", "decrypt"]
  );
}

// ─── API pública ───

/**
 * Cifra un archivo con AES-256-CBC.
 * @param {File|Blob} file  — archivo original
 * @param {{ keyMode?: "compat" | "sha256" }} [options]
 * @returns {Promise<{ blob: Blob, filename: string }>}
 *   blob     → IV + ciphertext en un solo Blob
 *   filename → nombre original + ".enc"
 */
export async function encryptFileForATIM(file, options = {}) {
  const key = await getAESKey(options.keyMode || "compat");
  const iv = crypto.getRandomValues(new Uint8Array(16));

  const plainBuffer = await file.arrayBuffer();

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: "AES-CBC", iv },
    key,
    plainBuffer
  );

  // Combinar IV + ciphertext en un solo buffer
  const combined = new Uint8Array(iv.length + cipherBuffer.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipherBuffer), iv.length);

  const blob = new Blob([combined], { type: "application/octet-stream" });
  const filename = (file.name || "file") + ".enc";

  return { blob, filename };
}

/**
 * Descifra un ArrayBuffer recibido que contenga IV (16 bytes) + ciphertext.
 * Útil si ATIM devuelve archivos cifrados.
 * @param {ArrayBuffer} encryptedBuffer
 * @returns {Promise<ArrayBuffer>} datos en claro
 */
export async function decryptBufferFromATIM(encryptedBuffer) {
  const key = await getAESKey("compat");
  const data = new Uint8Array(encryptedBuffer);
  const iv = data.slice(0, 16);
  const ciphertext = data.slice(16);

  return crypto.subtle.decrypt(
    { name: "AES-CBC", iv },
    key,
    ciphertext
  );
}
