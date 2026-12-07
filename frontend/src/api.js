const BASE = "http://localhost:8000/api";

export const tokens = {
  get: () => localStorage.getItem("fundiva_access"),
  set: (a, r) => { localStorage.setItem("fundiva_access", a); if (r) localStorage.setItem("fundiva_refresh", r); },
  clear: () => { localStorage.removeItem("fundiva_access"); localStorage.removeItem("fundiva_refresh"); },
};

async function refresh() {
  const refresh = localStorage.getItem("fundiva_refresh");
  if (!refresh) return false;
  const res = await fetch(`${BASE}/auth/refresh/`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return false;
  tokens.set((await res.json()).access);
  return true;
}

export async function api(path, { method = "GET", body, retry = true } = {}) {
  const isForm = body instanceof FormData;
  const headers = isForm ? {} : { "Content-Type": "application/json" };
  if (tokens.get()) headers.Authorization = `Bearer ${tokens.get()}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: isForm ? body : body && JSON.stringify(body) });
  if (res.status === 401 && retry && tokens.get() && (await refresh())) return api(path, { method, body, retry: false });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw data;
  return data;
}

// Flatten DRF error payloads into { field: "message" }
export const fieldErrors = (e) =>
  Object.fromEntries(Object.entries(e || {}).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]));
