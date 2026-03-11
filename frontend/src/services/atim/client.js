/**
 * ─── Cliente HTTP para la API de ATIM ───
 *
 * Wrapper sobre fetch que:
 *  • Inyecta automáticamente el Bearer token JWT
 *  • Refresca el token si está por expirar (transparente al caller)
 *  • Implementa timeout configurable
 *  • Reintentos automáticos ante errores de red
 *  • Rate-limiting local (máximo N requests concurrentes)
 *  • Logging para debugging
 */

import config from "./config.js";
import { getATIMToken } from "./auth.js";

// ─── Rate limiter sencillo ───

const MAX_CONCURRENT = 5;
let inflight = 0;
const queue = [];

function enqueue() {
  return new Promise((resolve) => {
    if (inflight < MAX_CONCURRENT) {
      inflight++;
      resolve();
    } else {
      queue.push(resolve);
    }
  });
}

function dequeue() {
  inflight--;
  if (queue.length > 0) {
    inflight++;
    queue.shift()();
  }
}

// ─── Fetch con auth + retry + timeout ───

/**
 * Realiza un request autenticado contra ATIM.
 *
 * @param {string} endpoint  — ruta relativa (ej. "/studies")
 * @param {RequestInit} options — opciones de fetch (method, body, headers extra, etc.)
 * @param {{ retries?: number, timeout?: number }} extra
 * @returns {Promise<Response>}
 */
export async function atimFetch(endpoint, options = {}, extra = {}) {
  const retries = extra.retries ?? config.maxRetries;
  const timeout = extra.timeout ?? config.requestTimeoutMs;

  // Esperar turno del rate-limiter
  await enqueue();

  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const token = await getATIMToken();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);

      const mergedHeaders = {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      };

      // No poner Content-Type si es FormData (el navegador lo genera con boundary)
      if (!(options.body instanceof FormData) && !mergedHeaders["Content-Type"]) {
        mergedHeaders["Content-Type"] = "application/json";
      }

      const response = await fetch(`${config.baseUrl}${endpoint}`, {
        ...options,
        headers: mergedHeaders,
        signal: controller.signal,
      });

      clearTimeout(timer);

      // 401 → forzar relogin y reintentar una vez
      if (response.status === 401 && attempt < retries) {
        sessionStorage.removeItem("atim_access_token");
        continue;
      }

      dequeue();
      return response;
    } catch (err) {
      lastError = err;
      // Si es abort por timeout o error de red, reintentar
      if (attempt < retries) {
        const backoff = Math.min(1000 * 2 ** attempt, 5000);
        console.warn(`[ATIM] Retry ${attempt + 1}/${retries} en ${backoff}ms — ${err.message}`);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
  }

  dequeue();
  throw lastError;
}
