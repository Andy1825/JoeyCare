/**
 * ─── Servicio de Autenticación JWT contra ATIM ───
 *
 * Gestiona el ciclo de vida del token:
 *  • Obtención inicial (login con client credentials)
 *  • Almacenamiento seguro en sessionStorage (no localStorage para mayor seguridad)
 *  • Refresco automático antes de que expire
 *  • Logout / revocación
 */

import config from "./config.js";

const TOKEN_KEY = "atim_access_token";
const TOKEN_EXPIRY_KEY = "atim_token_expiry";

// ─── Helpers internos ───

/** Decodifica la parte payload de un JWT sin verificar firma (solo para leer `exp`). */
function decodeJwtPayload(token) {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// ─── API pública ───

/**
 * Solicita un token JWT a ATIM usando client_credentials.
 * Guarda el token y su fecha de expiración en sessionStorage.
 * @returns {Promise<string>} access_token
 */
export async function loginToATIM() {
  const response = await fetch(`${config.baseUrl}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `ATIM auth failed (${response.status}): ${errorBody}`
    );
  }

  const data = await response.json();
  const token = data.access_token;

  // Guardar token
  sessionStorage.setItem(TOKEN_KEY, token);

  // Calcular expiración a partir del JWT (campo `exp`) o del response (`expires_in`)
  let expiryMs;
  const payload = decodeJwtPayload(token);
  if (payload?.exp) {
    expiryMs = payload.exp * 1000; // `exp` viene en segundos Unix
  } else if (data.expires_in) {
    expiryMs = Date.now() + data.expires_in * 1000;
  } else {
    expiryMs = Date.now() + 3600_000; // fallback: 1 hora
  }
  sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(expiryMs));

  return token;
}

/**
 * Devuelve el token almacenado. Si está a punto de expirar, lo refresca
 * automáticamente. Lanza error si no hay token (el usuario debe loguearse).
 * @returns {Promise<string>}
 */
export async function getATIMToken() {
  let token = sessionStorage.getItem(TOKEN_KEY);
  const expiryMs = Number(sessionStorage.getItem(TOKEN_EXPIRY_KEY) || "0");

  // Si no hay token o ya expiró / está por expirar → renovar
  if (!token || Date.now() >= expiryMs - config.tokenRefreshMarginMs) {
    token = await loginToATIM();
  }

  return token;
}

/**
 * Indica si hay una sesión ATIM activa (token presente y no expirado).
 */
export function isATIMAuthenticated() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const expiryMs = Number(sessionStorage.getItem(TOKEN_EXPIRY_KEY) || "0");
  return !!token && Date.now() < expiryMs;
}

/**
 * Limpia la sesión ATIM (logout local).
 */
export function logoutATIM() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_EXPIRY_KEY);
}
