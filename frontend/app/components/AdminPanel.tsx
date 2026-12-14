"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  type ActionResult,
  createOrgUser,
  deactivateOrgUser,
  fetchOrgUsers,
  type OrgUser,
  resetOrgUserPassword,
} from "../lib/admin";
import { useAuth } from "./AuthProvider";

// Pantalla del administrador de una empresa (paso 7.3): ver, crear, dar de baja y restablecer la
// contraseña de los usuarios de SU empresa. Las contraseñas las escribe el administrador (nunca
// se generan); se las pasa a la persona por un medio propio. La API controla todos los permisos:
// esconder botones acá es solo comodidad.
export default function AdminPanel() {
  const { state } = useAuth();

  if (state.status === "loading") return null;
  if (state.mode !== "empresa") {
    return <Notice>La administración de usuarios solo existe en el modo empresa.</Notice>;
  }
  if (state.status === "guest") {
    return (
      <Notice>
        <Link href="/login?next=/admin" className="underline underline-offset-4">
          Iniciá sesión
        </Link>{" "}
        para administrar los usuarios.
      </Notice>
    );
  }
  if (state.user.role !== "admin") {
    return <Notice>Solo los administradores de la empresa pueden ver esta página.</Notice>;
  }
  return <UserAdministration organization={state.user.organization} />;
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function UserAdministration({ organization }: { organization: string | null }) {
  const [users, setUsers] = useState<OrgUser[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Mensaje de lo último que salió bien; se anuncia sin interrumpir (role="status").
  const [status, setStatus] = useState("");

  const reload = useCallback(async () => {
    const list = await fetchOrgUsers();
    setLoadFailed(list === null);
    if (list) setUsers(list);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchOrgUsers().then((list) => {
      if (cancelled) return;
      setLoadFailed(list === null);
      if (list) setUsers(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function done(message: string) {
    setStatus(message);
    await reload();
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
        {organization && <p className="text-sm text-muted-foreground">{organization}</p>}
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {status}
      </p>
      {loadFailed && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo cargar la lista de usuarios. Recargá la página.
        </p>
      )}
      {users && <UserTable users={users} onDone={done} />}
      <CreateUserForm onDone={done} />
    </div>
  );
}

const STATUS_LABEL = (user: OrgUser) =>
  !user.isActive ? "Dado de baja" : user.isLocked ? "Bloqueado por intentos fallidos" : "Activo";

function UserTable({ users, onDone }: { users: OrgUser[]; onDone: (msg: string) => void }) {
  const captionId = useId();
  // Qué fila tiene abierta una acción: así solo hay un formulario abierto a la vez.
  const [open, setOpen] = useState<{
    id: number;
    action: "deactivate" | "password";
  } | null>(null);

  return (
    // Contenedor desplazable con nombre y foco de teclado: en pantallas chicas la tabla se
    // recorre de costado sin perder la relación entre celdas y encabezados.
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="overflow-x-auto rounded-xl border"
    >
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption id={captionId} className="sr-only">
          Usuarios de la empresa
        </caption>
        <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Usuario
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Rol
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Estado
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              open={open?.id === user.id ? open.action : null}
              onOpen={(action) => setOpen(action ? { id: user.id, action } : null)}
              onDone={(message) => {
                setOpen(null);
                onDone(message);
              }}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UserRow({
  user,
  open,
  onOpen,
  onDone,
}: {
  user: OrgUser;
  open: "deactivate" | "password" | null;
  onOpen: (action: "deactivate" | "password" | null) => void;
  onDone: (message: string) => void;
}) {
  const canChange = user.isActive && !user.isSelf;
  return (
    <>
      <tr className="border-b last:border-b-0">
        <th scope="row" className="px-3 py-2 font-normal">
          <span className="font-medium">{user.username}</span>
          {user.isSelf && <span className="text-muted-foreground"> (vos)</span>}
          {user.name && <span className="block text-muted-foreground">{user.name}</span>}
        </th>
        <td className="px-3 py-2">{user.role === "admin" ? "Administrador" : "Miembro"}</td>
        <td className="px-3 py-2">{STATUS_LABEL(user)}</td>
        <td className="px-3 py-2">
          {canChange && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                aria-expanded={open === "password"}
                onClick={() => onOpen(open === "password" ? null : "password")}
              >
                Restablecer contraseña
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-expanded={open === "deactivate"}
                onClick={() => onOpen(open === "deactivate" ? null : "deactivate")}
              >
                Dar de baja
              </Button>
            </div>
          )}
        </td>
      </tr>
      {open && (
        <tr className="border-b bg-muted/30">
          <td colSpan={4} className="px-3 py-3">
            {open === "password" ? (
              <ResetPasswordForm user={user} onCancel={() => onOpen(null)} onDone={onDone} />
            ) : (
              <ConfirmDeactivate user={user} onCancel={() => onOpen(null)} onDone={onDone} />
            )}
          </td>
        </tr>
      )}
    </>
  );
}

// Hook chico para las acciones: guarda "enviando" y el error para mostrar.
function useAction() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<ActionResult>): Promise<boolean> {
    setSending(true);
    setError(null);
    const result = await action();
    setSending(false);
    if (!result.ok) setError(result.message);
    return result.ok;
  }
  return { sending, error, run };
}

function ConfirmDeactivate({
  user,
  onCancel,
  onDone,
}: {
  user: OrgUser;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { sending, error, run } = useAction();
  return (
    // Confirmación en la misma pantalla (sin window.confirm): se puede leer y cancelar.
    <div className="flex flex-col gap-2">
      <p>
        ¿Dar de baja a <strong>{user.username}</strong>? No va a poder ingresar y se cierran sus
        sesiones. Sus documentos no se borran.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          variant="destructive"
          size="sm"
          disabled={sending}
          autoFocus
          onClick={async () => {
            if (await run(() => deactivateOrgUser(user.id))) {
              onDone(`${user.username} quedó dado de baja.`);
            }
          }}
        >
          Sí, dar de baja
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function ResetPasswordForm({
  user,
  onCancel,
  onDone,
}: {
  user: OrgUser;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { sending, error, run } = useAction();
  const fieldId = useId();
  const errorId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    if (await run(() => resetOrgUserPassword(user.id, password))) {
      onDone(`Contraseña de ${user.username} restablecida. Se cerraron sus sesiones.`);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor={fieldId}>Contraseña nueva para {user.username}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={fieldId}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          autoFocus
          className="max-w-xs"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <Button type="submit" size="sm" disabled={sending}>
          Guardar contraseña
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Al menos 12 caracteres. Pasásela a la persona por un medio seguro.
      </p>
      {error && (
        <p id={errorId} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function CreateUserForm({ onDone }: { onDone: (message: string) => void }) {
  const { sending, error, run } = useAction();
  const errorId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get("username") ?? "");
    const ok = await run(() =>
      createOrgUser({
        username,
        name: String(data.get("name") ?? ""),
        password: String(data.get("password") ?? ""),
        role: data.get("role") === "admin" ? "admin" : "member",
      }),
    );
    if (ok) {
      form.reset();
      onDone(`Usuario ${username.trim().toLowerCase()} creado.`);
    }
  }

  const invalid = error ? true : undefined;
  const describedBy = error ? errorId : undefined;
  return (
    <section aria-labelledby="new-user-title" className="flex flex-col gap-4">
      <h2 id="new-user-title" className="text-lg font-semibold">
        Crear usuario
      </h2>
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-username">Usuario</Label>
          {/* autocomplete off: es la cuenta de otra persona, no la del admin. */}
          <Input
            id="new-username"
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={40}
            required
            aria-invalid={invalid}
            aria-describedby={describedBy}
          />
          <p className="text-xs text-muted-foreground">
            De 3 a 40: minúsculas, números, punto, guion o guion bajo.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-name">Nombre (opcional)</Label>
          <Input id="new-name" name="name" autoComplete="off" maxLength={80} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-password">Contraseña inicial</Label>
          <Input
            id="new-password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            aria-invalid={invalid}
            aria-describedby={describedBy}
          />
          <p className="text-xs text-muted-foreground">Al menos 12 caracteres.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-role">Rol</Label>
          <select
            id="new-role"
            name="role"
            defaultValue="member"
            className="h-9 rounded-4xl border border-input bg-input/30 px-3 text-sm"
          >
            <option value="member">Miembro</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-sm text-destructive sm:col-span-2">
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={sending}>
            {sending ? "Creando…" : "Crear usuario"}
          </Button>
        </div>
      </form>
    </section>
  );
}
