// Sesión del usuario visto desde el navegador (paso 5.4.5).
// La cookie de sesión es HttpOnly: JavaScript no la puede leer. Por eso, para saber quién soy,
// le preguntamos a la API (/api/auth/me) y ella lee la cookie.

// "portfolio": invitados y GitHub (como siempre). "empresa": usuario y contraseña, sin invitados
// (etapa 7). Lo decide la API (APP_MODE) y lo informa en /api/auth/me.
export type AppMode = "portfolio" | "empresa";

export type AuthUser = {
  login: string;
  name: string | null;
  avatarUrl: string | null;
  role: "admin" | "member";
  organization: string | null;
};

export type MeResponse = { mode: AppMode; user: AuthUser | null };

const GITHUB_LOGIN_PATH = "/api/auth/github/login";
const MAX_DISPLAY_NAME_LENGTH = 40; // el mismo límite que valida lib/user.ts
// Usuarios de GitHub (letras, números y guiones) o con contraseña (también punto y guion bajo).
const LOGIN_FORMAT = /^[A-Za-z0-9._-]{1,40}$/;

// No confiamos ciegamente en la respuesta: si no tiene la forma esperada, somos invitados.
// La interfaz usa esto solo para decidir qué mostrar: los permisos los controla la API.
export function parseMeResponse(data: unknown): MeResponse {
  if (typeof data !== "object" || data === null) return { mode: "portfolio", user: null };
  const { authenticated, mode: rawMode, user } = data as Record<string, unknown>;
  const mode: AppMode = rawMode === "empresa" ? "empresa" : "portfolio";
  if (authenticated !== true || typeof user !== "object" || user === null) {
    return { mode, user: null };
  }

  const { login, name, avatar_url: avatarUrl, role, organization } = user as Record<
    string,
    unknown
  >;
  if (typeof login !== "string" || !LOGIN_FORMAT.test(login)) return { mode, user: null };
  return {
    mode,
    user: {
      login,
      name: typeof name === "string" && name.trim() !== "" ? name : null,
      avatarUrl:
        typeof avatarUrl === "string" && avatarUrl.startsWith("https://") ? avatarUrl : null,
      role: role === "admin" ? "admin" : "member",
      organization: typeof organization === "string" ? organization : null,
    },
  };
}

// Nombre para cursores y lista de conectados: el nombre de GitHub, o el usuario si no tiene.
export function displayNameFor(user: AuthUser): string {
  return (user.name?.trim() || user.login).slice(0, MAX_DISPLAY_NAME_LENGTH);
}

// Solo rutas de este mismo sitio ("/doc/..."), nunca "//otro-sitio" ni direcciones completas:
// así un link armado por otra persona no puede mandarte a otra página después del login.
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}

// "next" = a qué página volver después del login (la API además lo valida en el de GitHub).
export function loginUrl(mode: AppMode, currentPath: string): string {
  const base = mode === "empresa" ? "/login" : GITHUB_LOGIN_PATH;
  return `${base}?next=${encodeURIComponent(currentPath)}`;
}

export async function fetchCurrentUser(): Promise<MeResponse> {
  try {
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    if (!response.ok) return { mode: "portfolio", user: null };
    return parseMeResponse(await response.json());
  } catch {
    // API caída o sin red: seguimos como invitado (la API igual decide qué se puede abrir).
    return { mode: "portfolio", user: null };
  }
}

// Login con usuario y contraseña (modo empresa). Devuelve null si salió bien, o el mensaje de
// error para mostrar (el de la API es siempre el mismo: no dice si el usuario existe).
export async function loginRequest(username: string, password: string): Promise<string | null> {
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (response.ok) return null;
    if (response.status === 401) {
      const detail = ((await response.json()) as { detail?: unknown }).detail;
      if (typeof detail === "string") return detail;
    }
    return "No se pudo iniciar sesión. Probá de nuevo en unos minutos.";
  } catch {
    return "No hay conexión con el servidor. Probá de nuevo en unos minutos.";
  }
}

// Token corto para conectarse al servidor de sync (paso 5.5). La API lo emite para el usuario
// con sesión o para un invitado. Si falla, el provider avisa "sin permiso" y se reintenta.
const TOKEN_FORMAT = /^[\w-]+\.[\w-]+\.[\w-]+$/; // tres partes en base64url (JWT)

export function parseWsTokenResponse(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const token = (data as { token?: unknown }).token;
  if (typeof token !== "string" || token.length > 2048 || !TOKEN_FORMAT.test(token)) return null;
  return token;
}

export async function fetchWsToken(documentName: string): Promise<string> {
  const response = await fetch(`/api/auth/ws-token?doc=${encodeURIComponent(documentName)}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`No se pudo obtener el token: HTTP ${response.status}`);
  const token = parseWsTokenResponse(await response.json());
  if (!token) throw new Error("Respuesta de token inválida");
  return token;
}

export async function logoutRequest(): Promise<void> {
  // POST (no un link): un cambio de estado nunca va por GET.
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error(`Logout falló (${response.status})`);
}
