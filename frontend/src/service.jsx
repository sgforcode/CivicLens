import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const storageKey = 'civiclens.token';
const SessionContext = createContext(null);
export const NoticeContext = createContext(null);

export async function api(path, { method = 'GET', body, token, signal } = {}) {
  const endpoint = path === '/api/auth/me' && apiBase === '/api' ? path : apiBase + path;
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const deadline = AbortSignal.timeout(15000);
  const response = await fetch(endpoint, {
    method,
    cache: method === 'GET' ? 'no-store' : undefined,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const error = new Error(payload?.message || 'CivicLens could not complete this request.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function SessionProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(storageKey));
  const currentToken = useRef(token);
  const [profile, setProfile] = useState(null);
  const [restoreError, setRestoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const signOut = useCallback(expectedToken => {
    if (expectedToken && currentToken.current !== expectedToken) return false;
    currentToken.current = null;
    localStorage.removeItem(storageKey);
    setToken(null);
    setProfile(null);
    setRestoreError(false);
    return true;
  }, []);

  function signIn({ token: nextToken, id, role, fullname }) {
    currentToken.current = nextToken;
    localStorage.setItem(storageKey, nextToken);
    setProfile({ token: nextToken, id, role, fullname });
    setRestoreError(false);
    setToken(nextToken);
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api('/api/auth/me', { token, signal: controller.signal }).then(({ id, role, fullname }) => {
      if (!controller.signal.aborted) setProfile({ token, id, role, fullname });
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.status === 401) signOut(token);
      else setRestoreError(true);
    });
    return () => controller.abort();
  }, [token, attempt, signOut]);

  const session = profile?.token === token ? profile : null;
  const checking = Boolean(token && !session && !restoreError);
  function retrySession() {
    setRestoreError(false);
    setAttempt(value => value + 1);
  }

  return (
    <SessionContext.Provider value={{ session, checking, restoreError, retrySession, signIn, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}

export const useSession = () => useContext(SessionContext);
export const useNotice = () => useContext(NoticeContext);
