/**
 * ─── Servicio de Autenticación JWT contra ATIM ───
 *
 * Gestiona el ciclo de vida del token:
 *  • Obtención inicial (login con client credentials)
 *  • Almacenamiento seguro en sessionStorage
 *  • Refresco automático antes de que expire
 *  • Logout / revocación
 */

import config from "./config.js";

const TOKEN_KEY = "atim_access_token";
const TOKEN_EXPIRY_KEY = "atim_token_expiry";

let refreshTimer = null;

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
 * @returns {Promise<{success: boolean, token?: string, error?: string}>}
 */
export async function loginATIM() {
  try {
    const res = await fetch(`${config.baseURL}/auth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      return { success: false, error: err.detail || "Auth failed" };
    }

    const data = await res.json();
    const token = data.access_token;

    // Calcular expiración
    let expiryMs;
    const payload = decodeJwtPayload(token);
    if (payload?.exp) {
      expiryMs = payload.exp * 1000;
    } else if (data.expires_in) {
      expiryMs = Date.now() + data.expires_in * 1000;
    } else {
      expiryMs = Date.now() + 3600_000;
    }

    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(expiryMs));

    // Refresh automático al 80% del tiempo de vida
    const ttl = expiryMs - Date.now();
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => loginATIM(), ttl * 0.8);

    return { success: true, token };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Devuelve el token almacenado o null si expiró.
 * @returns {string|null}
 */
export function getATIMToken() {
  if (!isATIMAuthenticated()) return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

/**
 * ¿Hay un token ATIM válido (presente y no expirado)?
 */
export function isATIMAuthenticated() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const expiryMs = Number(sessionStorage.getItem(TOKEN_EXPIRY_KEY) || "0");
  return !!token && Date.now() < expiryMs - 30000;
}

/**
 * Limpia la sesión ATIM y cancela refresh.
 */
export function logoutATIM() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_EXPIRY_KEY);
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}

/**
 * Ping a ATIM (health check, no requiere auth).
 * @returns {Promise<boolean>}
 */
export async function pingATIM() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${config.baseURL}/health`, {
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}
