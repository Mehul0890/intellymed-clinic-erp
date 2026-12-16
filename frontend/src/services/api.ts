import { ModuleKey, User } from '../types';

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

const INTENDED_MODULE_KEY = 'intellymed_intended_module';
const AUTH_SYNC_STORAGE_KEY = 'intellymed_auth_sync_event';

let cachedBaseUrl: string | null = null;
let inMemoryToken: string | null = null;
let authGeneration = 0;
let refreshPromise: Promise<RefreshResult> | null = null;

const authChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('intellymed-auth') : null;

export type RefreshResult =
  | { status: 'authenticated'; user: User }
  | { status: 'unauthenticated' }
  | { status: 'network_error' };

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

export function saveIntendedModule(mod: ModuleKey): void {
  try {
    sessionStorage.setItem(INTENDED_MODULE_KEY, mod);
  } catch {
    // ignore storage errors
  }
}

export function consumeIntendedModule(): ModuleKey {
  try {
    const val = sessionStorage.getItem(INTENDED_MODULE_KEY) as ModuleKey | null;
    sessionStorage.removeItem(INTENDED_MODULE_KEY);
    return val || 'dashboard';
  } catch {
    return 'dashboard';
  }
}

function broadcastAuthEvent(type: 'SIGNED_IN' | 'SIGNED_OUT'): void {
  const payload = { type, ts: Date.now() };
  try {
    authChannel?.postMessage(payload);
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage/channel errors
  }
}

export function setAuthSession(token: string, broadcast = true): void {
  authGeneration += 1;
  inMemoryToken = token;
  if (broadcast) {
    broadcastAuthEvent('SIGNED_IN');
  }
}

export function clearAuthSession(broadcast = true): void {
  authGeneration += 1;
  inMemoryToken = null;
  if (broadcast) {
    broadcastAuthEvent('SIGNED_OUT');
  }
}

export function subscribeAuthSync(
  onRemoteSignIn: () => void,
  onRemoteSignOut: () => void
): () => void {
  const handlePayload = (payload: { type?: string } | null) => {
    if (!payload) return;
    if (payload.type === 'SIGNED_OUT') onRemoteSignOut();
    else if (payload.type === 'SIGNED_IN') onRemoteSignIn();
  };

  const onChannelMessage = (ev: MessageEvent) => handlePayload(ev.data);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === AUTH_SYNC_STORAGE_KEY && ev.newValue) {
      try {
        handlePayload(JSON.parse(ev.newValue));
      } catch {
        // ignore parse errors
      }
    }
  };

  authChannel?.addEventListener('message', onChannelMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    authChannel?.removeEventListener('message', onChannelMessage);
    window.removeEventListener('storage', onStorage);
  };
}

export async function tryRefreshSession(): Promise<RefreshResult> {
  if (refreshPromise) return refreshPromise;
  const startGen = authGeneration;
  refreshPromise = (async (): Promise<RefreshResult> => {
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

      // If user already signed in/out while refresh was in flight, do not overwrite newer state
      if (authGeneration !== startGen) {
        return { status: 'network_error' };
      }

      if (res.status === 401 || res.status === 403) {
        inMemoryToken = null;
        return { status: 'unauthenticated' };
      }

      if (!res.ok) {
        return { status: 'network_error' };
      }

      const data = (await res.json()) as { access_token: string; user: User };
      inMemoryToken = data.access_token;
      return { status: 'authenticated', user: data.user };
    } catch {
      return { status: 'network_error' };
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
    const refreshResult = await tryRefreshSession();
    if (refreshResult.status === 'authenticated' && inMemoryToken) {
      return request<T>(path, options, false);
    }
    if (refreshResult.status === 'unauthenticated') {
      clearAuthSession(false);
      window.dispatchEvent(new Event('intellymed-unauthorized'));
    } else {
      throw new Error('Temporary connection issue while verifying your session. Please retry.');
    }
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
    const refreshResult = await tryRefreshSession();
    if (refreshResult.status === 'authenticated' && inMemoryToken) {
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
