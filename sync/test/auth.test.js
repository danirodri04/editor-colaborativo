// Pruebas de la verificación del token de conexión (paso 5.5). `npm test`.
import assert from "node:assert/strict";
import { hkdfSync } from "node:crypto";
import { test } from "node:test";
import { SignJWT } from "jose";

import { AUDIENCE, ISSUER, signingKey, verifyWsToken } from "../auth.js";

const FAKE_SECRET = "clave-inventada-solo-para-pruebas-0123456789";
const key = signingKey(FAKE_SECRET);
const now = () => Math.floor(Date.now() / 1000);

function makeToken(claims = {}, { signWith = key, issuer = ISSUER, audience = AUDIENCE } = {}) {
  return new SignJWT({ sub: "guest", doc: "abc-1", ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(claims.iat ?? now())
    .setExpirationTime(claims.exp ?? now() + 60)
    .sign(signWith);
}

test("HKDF de Node da los vectores de la RFC 5869 (los mismos que prueba la API)", () => {
  const ikm = Buffer.alloc(22, 0x0b);
  const case1 = hkdfSync("sha256", ikm, Buffer.from([...Array(13).keys()]),
    Buffer.from([...Array(10).keys()].map((i) => 0xf0 + i)), 42);
  assert.equal(Buffer.from(case1).toString("hex"),
    "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865");
  const case3 = hkdfSync("sha256", ikm, Buffer.alloc(0), Buffer.alloc(0), 42);
  assert.equal(Buffer.from(case3).toString("hex"),
    "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8");
});

test("acepta invitados y usuarios con un token válido", async () => {
  const guest = await verifyWsToken(await makeToken(), { documentName: "abc-1", key });
  assert.deepEqual(guest, { subject: "guest", isGuest: true, login: null });
  const user = await verifyWsToken(await makeToken({ sub: "user:7", login: "octocat" }), {
    documentName: "abc-1",
    key,
  });
  assert.deepEqual(user, { subject: "user:7", isGuest: false, login: "octocat" });
});

test("rechaza un token de otro documento", async () => {
  await assert.rejects(verifyWsToken(await makeToken(), { documentName: "otro", key }), /otro documento/);
});

test("rechaza un token vencido", async () => {
  const token = await makeToken({ iat: now() - 120, exp: now() - 60 });
  await assert.rejects(verifyWsToken(token, { documentName: "abc-1", key }), { code: "ERR_JWT_EXPIRED" });
});

test("rechaza firmas con otra clave o con el secreto sin derivar", async () => {
  const other = await makeToken({}, { signWith: signingKey("otra-clave-inventada-0123456789abcdef") });
  await assert.rejects(verifyWsToken(other, { documentName: "abc-1", key }), { code: "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" });
  const raw = await makeToken({}, { signWith: new TextEncoder().encode(FAKE_SECRET) });
  await assert.rejects(verifyWsToken(raw, { documentName: "abc-1", key }), { code: "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" });
});

test("rechaza emisor o audiencia equivocados", async () => {
  await assert.rejects(verifyWsToken(await makeToken({}, { issuer: "otro" }), { documentName: "abc-1", key }), { code: "ERR_JWT_CLAIM_VALIDATION_FAILED" });
  await assert.rejects(verifyWsToken(await makeToken({}, { audience: "otro" }), { documentName: "abc-1", key }), { code: "ERR_JWT_CLAIM_VALIDATION_FAILED" });
});

test("rechaza tokens sin firma (alg none), vacíos o con sujeto raro", async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "none" })}.${b64({ sub: "user:1", doc: "abc-1", iss: ISSUER, aud: AUDIENCE, iat: now(), exp: now() + 60 })}.`;
  await assert.rejects(verifyWsToken(unsigned, { documentName: "abc-1", key }));
  await assert.rejects(verifyWsToken("", { documentName: "abc-1", key }), /ausente/);
  await assert.rejects(verifyWsToken(undefined, { documentName: "abc-1", key }), /ausente/);
  await assert.rejects(verifyWsToken(await makeToken({ sub: "admin" }), { documentName: "abc-1", key }), /sujeto/);
});
