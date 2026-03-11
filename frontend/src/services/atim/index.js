/**
 * ─── Barrel export del módulo ATIM ───
 *
 * Uso desde cualquier componente:
 *
 *   import { uploadDicomEncrypted, loginToATIM, pingATIM } from "../services/atim";
 */

// Configuración
export { default as atimConfig } from "./config.js";

// Autenticación
export { loginToATIM, getATIMToken, isATIMAuthenticated, logoutATIM } from "./auth.js";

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
  pingATIM,
} from "./api.js";
