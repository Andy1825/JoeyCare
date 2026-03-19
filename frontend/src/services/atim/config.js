/**
 * ─── Configuración centralizada para la integración con ATIM ───
 *
 * Todas las variables provienen de .env (prefijo VITE_ para que Vite las exponga).
 * NUNCA hardcodear secretos directamente en el código fuente.
 */

const config = {
  /** URL base de la API de ATIM */
  baseURL: import.meta.env.VITE_ATIM_BASE_URL || "http://localhost:8000/api/v1",

  /** Credenciales OAuth2 / JWT de JoeyCare contra ATIM */
  clientId: import.meta.env.VITE_ATIM_CLIENT_ID || "joeycare-frontend",
  clientSecret: import.meta.env.VITE_ATIM_CLIENT_SECRET || "joeycare-frontend-secret-2026",

  /** Clave AES-256 para cifrado de payload (doble capa) — debe coincidir con ATIM */
  aesKey: import.meta.env.VITE_ATIM_AES_KEY || "ATIM2026SecureKey32BytesLong!!",

  /** Tiempo (ms) antes de expiración para refrescar el token automáticamente */
  tokenRefreshMarginMs: 60_000, // 1 minuto antes de expirar

  /** Tiempo máximo de espera para cualquier request a ATIM (ms) */
  requestTimeoutMs: 30_000,

  /** Reintentos automáticos ante fallo de red */
  maxRetries: 2,
};

export default Object.freeze(config);
