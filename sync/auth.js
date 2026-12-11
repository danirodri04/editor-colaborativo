// Verificación del token de conexión (paso 5.5).
//
// La API emite el token (`GET /auth/ws-token`) y el navegador lo manda al conectarse.
// Acá se controla que lo haya firmado nuestra API, que no esté vencido y que sea para el
// documento que se está abriendo. Invitados y usuarios de GitHub pueden entrar los dos.
import { hkdfSync } from "node:crypto";
import { jwtVerify } from "jose";

// Tienen que coincidir con api/ws_tokens.py.
export const KEY_INFO = "editor-colaborativo ws-token v1";
export const ISSUER = "editor-api";
export const AUDIENCE = "editor-sync";
const SUBJECT = /^(guest|user:\d+)$/;

// La misma derivación HKDF-SHA256 que la API (RFC 5869, sin salt): sale la misma clave.
export function signingKey(apiSecret) {
  return new Uint8Array(hkdfSync("sha256", apiSecret, Buffer.alloc(0), KEY_INFO, 32));
}

// Devuelve quién se conecta o lanza un error si el token no sirve.
export async function verifyWsToken(token, { documentName, key }) {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) {
    throw new Error("token ausente o inválido");
  }
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"], // nunca el algoritmo que diga el token (por ejemplo "none")
    issuer: ISSUER,
    audience: AUDIENCE,
    requiredClaims: ["exp", "iat", "sub", "doc"],
  });
  // Un token sirve para un solo documento.
  if (payload.doc !== documentName) throw new Error("el token es de otro documento");
  if (typeof payload.sub !== "string" || !SUBJECT.test(payload.sub)) {
    throw new Error("sujeto inválido");
  }
  const login = typeof payload.login === "string" ? payload.login : null;
  return { subject: payload.sub, isGuest: payload.sub === "guest", login };
}
