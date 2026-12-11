// Pruebas de "guardar versión" en el sync (paso 5.6). `npm test`. Sin red: la API es falsa.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";

import {
  authorIdOf,
  createStatelessHandler,
  MIN_INTERVAL_MS,
  parseVersionRequest,
  RESULT_TYPE,
} from "../versions.js";

function fakeConnection(identity) {
  const sent = [];
  return { context: { identity }, sendStateless: (p) => sent.push(JSON.parse(p)), sent };
}

const user = { subject: "user:7", isGuest: false, login: "octocat" };
const guest = { subject: "guest", isGuest: true, login: null };
const request = (kind = "manual", requestId = "req-1") =>
  JSON.stringify({ type: "save-version", kind, requestId });

function docWithText(text) {
  const doc = new Y.Doc();
  doc.getXmlFragment("default").insert(0, [new Y.XmlText(text)]);
  return doc;
}

test("lee solo pedidos bien formados", () => {
  assert.deepEqual(parseVersionRequest(request()), { kind: "manual", requestId: "req-1" });
  assert.deepEqual(parseVersionRequest(request("before_restore")).kind, "before_restore");
  for (const bad of ["no es json", "null", "{}", JSON.stringify({ type: "otra-cosa" }),
    request("auto"), request("manual", "<script>"), request("manual", "x".repeat(65))]) {
    assert.equal(parseVersionRequest(bad), null, bad);
  }
});

test("saca el id del autor solo de usuarios", () => {
  assert.equal(authorIdOf(user), 7);
  assert.equal(authorIdOf(guest), null);
  assert.equal(authorIdOf(undefined), null);
  assert.equal(authorIdOf({ subject: "user:abc" }), null);
});

test("un usuario guarda el contenido actual del documento (no lo que mande el navegador)", async () => {
  const calls = [];
  const handler = createStatelessHandler({
    saveVersion: async (args) => (calls.push(args), { id: 42 }),
  });
  const connection = fakeConnection(user);
  const document = docWithText("hola");
  await handler({ connection, documentName: "abc", document, payload: request() });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].authorId, 7);
  assert.equal(calls[0].kind, "manual");
  const copy = new Y.Doc();
  Y.applyUpdate(copy, calls[0].content);
  assert.equal(copy.getXmlFragment("default").toString(), "hola");
  assert.deepEqual(connection.sent, [{ type: RESULT_TYPE, requestId: "req-1", ok: true, id: 42 }]);
});

test("un invitado no puede guardar versiones", async () => {
  let called = false;
  const handler = createStatelessHandler({ saveVersion: async () => ((called = true), { id: 1 }) });
  const connection = fakeConnection(guest);
  await handler({ connection, documentName: "abc", document: new Y.Doc(), payload: request() });
  assert.equal(called, false);
  assert.equal(connection.sent[0].error, "login-required");
});

test("frena pedidos demasiado seguidos de la misma conexión", async () => {
  let clock = 1_000_000;
  const handler = createStatelessHandler({ saveVersion: async () => ({ id: 1 }), now: () => clock });
  const connection = fakeConnection(user);
  const send = () => handler({ connection, documentName: "abc", document: new Y.Doc(), payload: request() });
  await send();
  await send();
  clock += MIN_INTERVAL_MS;
  await send();
  assert.deepEqual(connection.sent.map((m) => (m.ok ? true : m.error)), [true, "too-fast", true]);
});

test("si la API falla, responde el error sin romper el servidor", async () => {
  const handler = createStatelessHandler({ saveVersion: async () => { throw new Error("HTTP 500"); } });
  const connection = fakeConnection(user);
  await handler({ connection, documentName: "abc", document: new Y.Doc(), payload: request() });
  assert.equal(connection.sent[0].error, "save-failed");
});

test("ignora mensajes que no son para el historial", async () => {
  const handler = createStatelessHandler({ saveVersion: async () => ({ id: 1 }) });
  const connection = fakeConnection(user);
  await handler({ connection, documentName: "abc", document: new Y.Doc(), payload: "hola" });
  assert.equal(connection.sent.length, 0);
});
