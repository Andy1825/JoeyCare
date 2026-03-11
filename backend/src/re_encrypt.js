/**
 * Re-encrypts data that was encrypted with the FALLBACK key
 * so it uses the correct .env ENCRYPTION_KEY instead.
 */
import dotenv from "dotenv";
dotenv.config();

import crypto from "crypto";
import mysql from "mysql2/promise";

const ALGORITHM = "aes-256-cbc";

// The fallback key that was accidentally used during migrate_encrypt.js
const OLD_KEY = Buffer.from("clave_de_32_caracteres_para_aes256", "utf8").slice(0, 32);
// The correct key from .env
const NEW_KEY = Buffer.from(process.env.ENCRYPTION_KEY, "utf8").slice(0, 32);

console.log("OLD key (first 8 bytes hex):", OLD_KEY.slice(0, 8).toString("hex"));
console.log("NEW key (first 8 bytes hex):", NEW_KEY.slice(0, 8).toString("hex"));

if (OLD_KEY.equals(NEW_KEY)) {
  console.log("Keys are the same, nothing to do.");
  process.exit(0);
}

function decryptWithKey(encryptedText, key) {
  const parts = encryptedText.split(":");
  if (parts.length !== 2) throw new Error("Formato inválido");
  const iv = Buffer.from(parts[0], "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  let decrypted = decipher.update(parts[1], "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

function encryptWithKey(text, key) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return iv.toString("hex") + ":" + encrypted;
}

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT,
  });

  // --- Re-encrypt neonato.documento ---
  console.log("\n--- Re-encrypting neonato.documento ---");
  const [neonatos] = await pool.query("SELECT id, documento FROM neonato");
  let countDoc = 0;
  for (const row of neonatos) {
    if (!row.documento || !row.documento.includes(":")) continue;
    try {
      const plaintext = decryptWithKey(row.documento, OLD_KEY);
      const newCipher = encryptWithKey(plaintext, NEW_KEY);
      await pool.query("UPDATE neonato SET documento = ? WHERE id = ?", [newCipher, row.id]);
      countDoc++;
      if (countDoc <= 3) console.log(`  ID ${row.id}: "${plaintext}" -> re-encrypted`);
    } catch (e) {
      console.warn(`  ID ${row.id}: skip (${e.message})`);
    }
  }
  console.log(`  Total re-encrypted: ${countDoc}`);

  // --- Re-encrypt acudiente.telefono ---
  console.log("\n--- Re-encrypting acudiente.telefono ---");
  const [acudientes] = await pool.query("SELECT id, telefono, correo FROM acudiente");
  let countTel = 0, countCorreo = 0;
  for (const row of acudientes) {
    // telefono
    if (row.telefono && row.telefono.includes(":")) {
      try {
        const plaintext = decryptWithKey(row.telefono, OLD_KEY);
        const newCipher = encryptWithKey(plaintext, NEW_KEY);
        await pool.query("UPDATE acudiente SET telefono = ? WHERE id = ?", [newCipher, row.id]);
        countTel++;
        if (countTel <= 3) console.log(`  ID ${row.id} telefono: "${plaintext}" -> re-encrypted`);
      } catch (e) {
        console.warn(`  ID ${row.id} telefono: skip (${e.message})`);
      }
    }
    // correo
    if (row.correo && row.correo.includes(":")) {
      try {
        const plaintext = decryptWithKey(row.correo, OLD_KEY);
        const newCipher = encryptWithKey(plaintext, NEW_KEY);
        await pool.query("UPDATE acudiente SET correo = ? WHERE id = ?", [newCipher, row.id]);
        countCorreo++;
        if (countCorreo <= 3) console.log(`  ID ${row.id} correo: "${plaintext}" -> re-encrypted`);
      } catch (e) {
        console.warn(`  ID ${row.id} correo: skip (${e.message})`);
      }
    }
  }
  console.log(`  Total telefono re-encrypted: ${countTel}`);
  console.log(`  Total correo re-encrypted: ${countCorreo}`);

  await pool.end();
  console.log("\n✅ Re-encryption complete!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
