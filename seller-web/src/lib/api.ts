export type PortalRole = "SELLER" | "ADMIN";
export interface PortalProfile {
  id: string;
  email: string;
  role: PortalRole;
  displayName?: string | null;
}
export interface PortalSession {
  accessToken: string;
  user: PortalProfile;
}
const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
export const sessionKey = (role: PortalRole) =>
  `rescuebite.portal.${role.toLowerCase()}`;
export function getSession(role: PortalRole): PortalSession | null {
  try {
    const session: PortalSession = JSON.parse(
      localStorage.getItem(sessionKey(role)) || "null",
    );
    if (!session || session.user?.role !== role || !session.accessToken)
      return null;
    const token = session.accessToken
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    return JSON.parse(atob(token)).exp * 1000 > Date.now() ? session : null;
  } catch {
    return null;
  }
}
export const getToken = (role: PortalRole = "SELLER") =>
  getSession(role)?.accessToken ?? null;
export function saveAuth(token: string, user: PortalSession["user"]) {
  localStorage.setItem(
    sessionKey(user.role),
    JSON.stringify({ accessToken: token, user }),
  );
}
export function clearAuth(role: PortalRole = "SELLER") {
  localStorage.removeItem(sessionKey(role));
}
export async function apiJson<T>(
  path: string,
  options: RequestInit = {},
  role: PortalRole = path.startsWith("/admin") ? "ADMIN" : "SELLER",
): Promise<T> {
  const token = path.startsWith("/auth/") ? null : getToken(role);
  const headers = new Headers(options.headers);
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    signal: options.signal ?? AbortSignal.timeout(15000),
    headers,
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) {
    const sentToken = headers.get("Authorization")?.slice(7);
    const currentToken = getToken(role);
    if (sentToken && currentToken && sentToken !== currentToken) {
      throw new ApiError("Sesi sudah diperbarui. Silakan coba lagi.", 409);
    }
  }
  if (!response.ok)
    throw new ApiError(
      Array.isArray(body.message)
        ? body.message.join(". ")
        : body.message || "Permintaan belum berhasil. Coba lagi.",
      response.status,
    );
  return body as T;
}
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
