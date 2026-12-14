"use client";

import { RiLoginBoxLine } from "@remixicon/react";
import Link from "next/link";
import { type FormEvent, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { loginRequest, safeNextPath } from "../lib/auth";
import { useAuth } from "./AuthProvider";

// Formulario de login con usuario y contraseña (modo empresa, paso 7.2). Sigue la guía de
// formularios de inicio de sesión: <form> con <label>, campos obligatorios, autocomplete
// "username" / "current-password" (el gestor de contraseñas los reconoce), sin corrector en el
// usuario, se puede pegar la contraseña y se puede mostrar para revisarla.
export default function LoginForm() {
  const { state } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const errorId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSending(true);
    setError(null);
    const problem = await loginRequest(
      String(form.get("username") ?? ""),
      String(form.get("password") ?? ""),
    );
    if (problem) {
      setError(problem);
      setSending(false);
      return;
    }
    // Recarga completa: así toda la app vuelve a preguntar quién soy, ya con la sesión nueva.
    const next = new URLSearchParams(window.location.search).get("next");
    window.location.assign(safeNextPath(next));
  }

  if (state.status === "loading") return null;

  if (state.mode !== "empresa") {
    return (
      <p className="text-sm text-muted-foreground">
        En esta instalación se ingresa con GitHub, desde el botón de la barra superior.
      </p>
    );
  }

  if (state.status === "user") {
    return (
      <p className="text-sm text-muted-foreground">
        Ya iniciaste sesión como <strong>{state.user.login}</strong>.{" "}
        <Link href="/" className="underline underline-offset-4">
          Ir a mis documentos
        </Link>
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="username">Usuario</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          maxLength={100}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="current-password">Contraseña</Label>
        <Input
          id="current-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="done"
          maxLength={128}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <Label className="font-normal text-muted-foreground">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(event) => setShowPassword(event.target.checked)}
            className="size-4 accent-primary"
          />
          Mostrar contraseña
        </Label>
      </div>
      {/* role="alert": el error se anuncia apenas aparece en los lectores de pantalla. */}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={sending}>
        <RiLoginBoxLine data-icon="inline-start" />
        {sending ? "Ingresando…" : "Ingresar"}
      </Button>
      <p className="text-xs text-muted-foreground">
        ¿Olvidaste la contraseña? Pedile al administrador de tu empresa que te la restablezca.
      </p>
    </form>
  );
}
