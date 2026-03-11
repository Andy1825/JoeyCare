/**
 * Script de migración: encripta los campos sensibles que están en texto plano.
 *  - neonato.documento
 *  - acudiente.telefono
 *  - acudiente.correo
 *
 * Uso:  node src/migrate_encrypt.js
 *
 * Solo encripta filas cuyo valor NO tiene el formato  hex(32):hex(…)
 * (es decir, que aún están en texto plano).
 */
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import path from "path";
import { fileURLToPath } from "url";
import { encrypt } from "./utils/encryption.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const isEncrypted = (val) =>
  typeof val === "string" && /^[0-9a-f]{32}:[0-9a-f]+$/i.test(val);

async function migrate() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT,
    charset: "utf8mb4",
  });

  // 1) Encriptar neonato.documento
  const [neonatos] = await pool.query("SELECT id, documento FROM neonato");
  let countNeo = 0;
  for (const row of neonatos) {
    if (!isEncrypted(row.documento)) {
      const enc = encrypt(row.documento);
      await pool.query("UPDATE neonato SET documento = ? WHERE id = ?", [enc, row.id]);
      countNeo++;
    }
  }
  console.log(`neonato.documento: ${countNeo} filas encriptadas de ${neonatos.length}`);

  // 2) Encriptar acudiente.telefono y acudiente.correo
  const [acudientes] = await pool.query("SELECT id, telefono, correo FROM acudiente");
  let countTel = 0;
  let countCorr = 0;
  for (const row of acudientes) {
    const updates = [];
    const params = [];

    if (!isEncrypted(row.telefono)) {
      updates.push("telefono = ?");
      params.push(encrypt(row.telefono));
      countTel++;
    }
    if (!isEncrypted(row.correo)) {
      updates.push("correo = ?");
      params.push(encrypt(row.correo));
      countCorr++;
    }

    if (updates.length > 0) {
      params.push(row.id);
      await pool.query(`UPDATE acudiente SET ${updates.join(", ")} WHERE id = ?`, params);
    }
  }
  console.log(`acudiente.telefono: ${countTel} filas encriptadas de ${acudientes.length}`);
  console.log(`acudiente.correo:   ${countCorr} filas encriptadas de ${acudientes.length}`);

  await pool.end();
  console.log("\n✅ Migración completada.");
}

migrate().catch((err) => {
  console.error("Error en migración:", err);
  process.exit(1);
});
