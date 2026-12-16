import { User } from '../types';

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      getApiBaseUrl: () => Promise<string>;
      printWindow: () => Promise<void>;
      savePdfDialog: (defaultName: string) => Promise<boolean>;
    };
  }
}

let cachedBaseUrl: string | null = null;
let inMemoryToken: string | null = null;
let refreshPromise: Promise<User | null> | null = null;

export async function getApiBase(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  if (typeof window !== 'undefined' && window.electronAPI?.getApiBaseUrl) {
    try {
      const url = await window.electronAPI.getApiBaseUrl();
      if (url) {
        cachedBaseUrl = url;
        return url;
      }
    } catch {
      // Fallback to relative /api
    }
  }
  cachedBaseUrl = '/api';
  return cachedBaseUrl;
}

export function getToken(): string | null {
  return inMemoryToken;
}

export function setAuthSession(token: string): void {
  inMemoryToken = token;
}

export function clearAuthSession(): void {
  inMemoryToken = null;
}

export async function tryRefreshSession(): Promise<User | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const base = await getApiBase();
      const res = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (!res.ok) {
        clearAuthSession();
        return null;
      }
      const data = (await res.json()) as { access_token: string; user: User };
      setAuthSession(data.access_token);
      return data.user;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function request<T>(path: string, options: RequestInit = {}, allowRetry = true): Promise<T> {
  const base = await getApiBase();
  const headers = new Headers(options.headers || {});
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && allowRetry && !path.startsWith('/auth/')) {
    const refreshedUser = await tryRefreshSession();
    if (refreshedUser && inMemoryToken) {
      return request<T>(path, options, false);
    }
    clearAuthSession();
    window.dispatchEvent(new Event('intellymed-unauthorized'));
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (typeof err.detail === 'string') msg = err.detail;
      else if (Array.isArray(err.detail)) msg = err.detail.map((d: { msg?: string }) => d.msg).join(', ');
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function downloadFile(path: string, filename: string, method: 'GET' | 'POST' = 'GET'): Promise<void> {
  const base = await getApiBase();
  const headers = new Headers({ 'X-Requested-With': 'XMLHttpRequest' });
  if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);

  let res = await fetch(`${base}${path}`, { method, headers, credentials: 'include' });
  if (res.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed && inMemoryToken) {
      headers.set('Authorization', `Bearer ${inMemoryToken}`);
      res = await fetch(`${base}${path}`, { method, headers, credentials: 'include' });
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to download file (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
