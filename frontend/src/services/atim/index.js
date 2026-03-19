/**
 * ─── Barrel export del módulo ATIM ───
 *
 * Uso desde cualquier componente:
 *
 *   import { uploadDicomEncrypted, loginATIM, pingATIM } from "../services/atim";
 */

// Configuración
export { default as atimConfig } from "./config.js";

// Autenticación
export { loginATIM, getATIMToken, isATIMAuthenticated, logoutATIM, pingATIM } from "./auth.js";

// Cifrado
export { encryptFileForATIM, decryptBufferFromATIM } from "./crypto.js";

// Cliente HTTP
export { atimFetch } from "./client.js";

// Servicios de alto nivel
export {
  getStudies,
  getStudyById,
  getATIMNeonatos,
  uploadDicom,
  uploadDicomEncrypted,
  downloadAndDecrypt,
} from "./api.js";
