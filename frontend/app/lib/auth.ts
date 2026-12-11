// Sesión del usuario visto desde el navegador (paso 5.4.5).
// La cookie de sesión es HttpOnly: JavaScript no la puede leer. Por eso, para saber quién soy,
// le preguntamos a la API (/api/auth/me) y ella lee la cookie.

export type AuthUser = {
  login: string;
  name: string | null;
  avatarUrl: string | null;
};

const LOGIN_PATH = "/api/auth/github/login";
const MAX_DISPLAY_NAME_LENGTH = 40; // el mismo límite que valida lib/user.ts

// No confiamos ciegamente en la respuesta: si no tiene la forma esperada, somos invitados.
export function parseMeResponse(data: unknown): AuthUser | null {
  if (typeof data !== "object" || data === null) return null;
  const { authenticated, user } = data as Record<string, unknown>;
  if (authenticated !== true || typeof user !== "object" || user === null) return null;

  const { login, name, avatar_url: avatarUrl } = user as Record<string, unknown>;
  if (typeof login !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(login)) return null;
  return {
    login,
    name: typeof name === "string" && name.trim() !== "" ? name : null,
    avatarUrl:
      typeof avatarUrl === "string" && avatarUrl.startsWith("https://") ? avatarUrl : null,
  };
}

// Nombre para cursores y lista de conectados: el nombre de GitHub, o el usuario si no tiene.
export function displayNameFor(user: AuthUser): string {
  return (user.name?.trim() || user.login).slice(0, MAX_DISPLAY_NAME_LENGTH);
}

// "next" = a qué página volver después del login (la API además lo valida).
export function loginUrl(currentPath: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(currentPath)}`;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    if (!response.ok) return null;
    return parseMeResponse(await response.json());
  } catch {
    // API caída o sin red: seguimos como invitado (se puede editar igual).
    return null;
  }
}

export async function logoutRequest(): Promise<void> {
  // POST (no un link): un cambio de estado nunca va por GET.
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error(`Logout falló (${response.status})`);
}
