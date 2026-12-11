/**
 * Thin client for the site's Node API (cookie session).
 *
 * VITE_API_URL (web/.env.production, web/.env, …) is the API's public origin, e.g.
 * https://api.atomcchickens.co.zw. It is built into the site. Leave it empty to call the API on the
 * site's own origin (the Vite dev proxy, or the web image's nginx proxy).
 */

export const API_BASE = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

/** Absolute URL for an API path such as "/api/blog". */
export const apiUrl = (path: string) => `${API_BASE}${path}`;

/**
 * URL for an image the API stored, such as "/uploads/abc-800.webp". Images are saved as relative
 * paths, so they keep working if the API moves. Other URLs (external, /img/… in public/) pass through.
 */
export function assetUrl(url: string): string;
export function assetUrl(url: string | null | undefined): string | undefined;
export function assetUrl(url: string | null | undefined) {
  if (!url) return undefined;
  return url.startsWith("/uploads/") ? `${API_BASE}${url}` : url;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type ApiInit = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit };

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, headers: rawHeaders, ...rest } = init;
  const headers = new Headers(rawHeaders);
  let body = init.body;
  if (json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }

  const res = await fetch(apiUrl(path), { ...rest, headers, body, credentials: "include" });
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

/** Multipart upload with progress reporting (fetch can't report upload progress). */
export function uploadWithProgress<T>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl(path));
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: { error?: string } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON response */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new ApiError(xhr.status, data?.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error. Check your connection."));
    xhr.send(form);
  });
}
