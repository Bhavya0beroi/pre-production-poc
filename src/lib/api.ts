/**
 * Single place for API origin. Production builds must set VITE_API_URL on the
 * frontend service (Railway) to the backend service URL, e.g.
 * https://your-api-service.up.railway.app — no trailing slash.
 */

/** Local API port — avoid 3001 when a stray Vite instance binds there. */
export const DEV_API_PORT = 3002;

/** Railway values are sometimes set without a scheme; bare hosts must be absolute HTTPS URLs. */
function normalizeApiOrigin(raw: string): string {
  let value = raw.trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(value)) {
    value = `https://${value}`;
  }
  return value;
}

export function getApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL;
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
    return normalizeApiOrigin(fromEnv);
  }
  if (import.meta.env.DEV) {
    // Same-origin requests hit Vite on :3000; /api is proxied to the Express server.
    return '';
  }
  const message =
    '[ShootFlow] VITE_API_URL is missing. Set it on the frontend Railway service to your API public URL (no trailing slash), then rebuild the frontend.';
  console.error(message);
  throw new Error(message);
}

/** @param path Must start with `/api/...` */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}

export const API_BASE_URL = getApiBaseUrl();