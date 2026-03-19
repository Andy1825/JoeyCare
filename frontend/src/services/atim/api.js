/**
 * ─── Servicios de alto nivel para ATIM ───
 *
 * Funciones listas para usar desde componentes React.
 * Cada función maneja auth, cifrado y errores internamente.
 */

import { atimFetch } from "./client.js";
import { encryptFileForATIM, decryptBufferFromATIM } from "./crypto.js";

// ──────────────────────────────
//  Estudios
// ──────────────────────────────

/**
 * Obtiene la lista de estudios disponibles en ATIM.
 * @returns {Promise<Object[]>}
 */
export async function getStudies() {
  const res = await atimFetch("/studies");
  if (!res.ok) throw new Error(`Error al obtener estudios: ${res.status}`);
  return res.json();
}

/**
 * Obtiene los detalles de un estudio por ID.
 * @param {string|number} studyId
 */
export async function getStudyById(studyId) {
  const res = await atimFetch(`/studies/${studyId}`);
  if (!res.ok) throw new Error(`Estudio ${studyId} no encontrado: ${res.status}`);
  return res.json();
}

// ──────────────────────────────
//  Transferencia de neonatos
// ──────────────────────────────

/**
 * Consulta la lista de neonatos sincronizados en ATIM (mirror de JoeyCare).
 */
export async function getATIMNeonatos() {
  const res = await atimFetch("/transfer/joeycare/neonatos");
  if (!res.ok) throw new Error(`Error al obtener neonatos de ATIM: ${res.status}`);
  return res.json();
}

// ──────────────────────────────
//  Upload DICOM
// ──────────────────────────────

/**
 * Sube un archivo DICOM **sin** cifrado de doble capa (solo TLS).
 * @param {File} file
 * @returns {Promise<Object>} respuesta de ATIM
 */
export async function uploadDicom(file) {
  const formData = new FormData();
  formData.append("file", file);

  const res = await atimFetch("/upload/dicom", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Error al subir DICOM: ${res.status} – ${body}`);
  }
  return res.json();
}

/**
 * Sube un archivo DICOM **con** cifrado AES-256-CBC de doble capa.
 * El archivo se cifra en el navegador antes de salir.
 * @param {File} file
 * @returns {Promise<Object>} respuesta de ATIM
 */
export async function uploadDicomEncrypted(file) {
  const doUpload = async (keyMode) => {
    const { blob, filename } = await encryptFileForATIM(file, { keyMode });
    const formData = new FormData();
    formData.append("file", blob, filename);

    return atimFetch("/upload/dicom/encrypted", {
      method: "POST",
      body: formData,
    });
  };

  let res = await doUpload("compat");

  if (!res.ok) {
    const body = await res.text();
    const lowerBody = body.toLowerCase();
    const canRetryWithSha =
      res.status === 400 &&
      (lowerBody.includes("descifrar") || lowerBody.includes("clave") || lowerBody.includes("decrypt"));

    if (canRetryWithSha) {
      res = await doUpload("sha256");
      if (res.ok) return res.json();

      const retryBody = await res.text();
      throw new Error(`Error al subir DICOM cifrado: ${res.status} – ${retryBody}`);
    }

    throw new Error(`Error al subir DICOM cifrado: ${res.status} – ${body}`);
  }

  return res.json();
}

// ──────────────────────────────
//  Download / Descifrado
// ──────────────────────────────

/**
 * Descarga un archivo cifrado de ATIM y lo descifra en el navegador.
 * @param {string} fileUrl — URL completa o path relativo del archivo en ATIM
 * @returns {Promise<ArrayBuffer>} bytes del archivo en claro
 */
export async function downloadAndDecrypt(fileUrl) {
  const endpoint = fileUrl.startsWith("/") ? fileUrl : `/${fileUrl}`;
  const res = await atimFetch(endpoint);
  if (!res.ok) throw new Error(`Error al descargar archivo: ${res.status}`);
  const encryptedBuffer = await res.arrayBuffer();
  return decryptBufferFromATIM(encryptedBuffer);
}

// ──────────────────────────────
//  Health check
// ──────────────────────────────

/**
 * Verifica que ATIM esté disponible.
 * @returns {Promise<boolean>}
 */
export async function pingATIM() {
  try {
    const res = await atimFetch("/health", {}, { retries: 0, timeout: 5000 });
    return res.ok;
  } catch {
    return false;
  }
}
