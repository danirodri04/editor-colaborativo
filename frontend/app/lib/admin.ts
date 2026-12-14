// Pedidos de la pantalla de administración (paso 7.3) a /api/org/* (Next los pasa a la API).
// Los permisos los controla la API: acá solo se arma el pedido y se valida la respuesta.

export type OrgUser = {
  id: number;
  username: string;
  name: string | null;
  role: "admin" | "member";
  isActive: boolean;
  isLocked: boolean;
  isSelf: boolean;
};

// Resultado de una acción: ok, o el mensaje para mostrar.
export type ActionResult = { ok: true } | { ok: false; message: string };

const GENERIC_ERROR = "No se pudo completar. Probá de nuevo en unos minutos.";

function parseUser(data: unknown): OrgUser | null {
  if (typeof data !== "object" || data === null) return null;
  const u = data as Record<string, unknown>;
  if (typeof u.id !== "number" || typeof u.username !== "string") return null;
  return {
    id: u.id,
    username: u.username,
    name: typeof u.name === "string" && u.name.trim() !== "" ? u.name : null,
    role: u.role === "admin" ? "admin" : "member",
    isActive: u.is_active === true,
    isLocked: u.is_locked === true,
    isSelf: u.is_self === true,
  };
}

export function parseUserList(data: unknown): OrgUser[] {
  if (!Array.isArray(data)) return [];
  return data.map(parseUser).filter((user): user is OrgUser => user !== null);
}

export async function fetchOrgUsers(): Promise<OrgUser[] | null> {
  try {
    const response = await fetch("/api/org/users", { cache: "no-store" });
    if (!response.ok) return null;
    return parseUserList(await response.json());
  } catch {
    return null;
  }
}

// El detalle de un 400 viene de la API y está pensado para mostrarse ("Ese usuario ya existe").
async function send(path: string, body?: object): Promise<ActionResult> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.ok) return { ok: true };
    if (response.status === 400) {
      const detail = ((await response.json()) as { detail?: unknown }).detail;
      if (typeof detail === "string") return { ok: false, message: detail };
    }
    if (response.status === 401)
      return { ok: false, message: "Tu sesión venció. Volvé a ingresar." };
    return { ok: false, message: GENERIC_ERROR };
  } catch {
    return { ok: false, message: "No hay conexión con el servidor." };
  }
}

export function createOrgUser(user: {
  username: string;
  name: string;
  password: string;
  role: "admin" | "member";
}): Promise<ActionResult> {
  return send("/api/org/users", { ...user, name: user.name.trim() || null });
}

export function deactivateOrgUser(id: number): Promise<ActionResult> {
  return send(`/api/org/users/${id}/deactivate`);
}

export function resetOrgUserPassword(id: number, password: string): Promise<ActionResult> {
  return send(`/api/org/users/${id}/password`, { password });
}
