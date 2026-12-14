"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { toast } from "sonner";

import { type AppMode, type AuthUser, fetchCurrentUser, logoutRequest } from "../lib/auth";

// mode: "portfolio" (invitados y GitHub) o "empresa" (usuario y contraseña, sin invitados).
export type AuthState =
  | { status: "loading" } // todavía no sabemos (el primer instante)
  | { status: "guest"; mode: AppMode }
  | { status: "user"; mode: AppMode; user: AuthUser };

type AuthContextValue = {
  state: AuthState;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Si la API nos devolvió con ?login=error, avisamos y limpiamos la URL.
function showLoginErrorFromUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("login") !== "error") return;
  toast.error("No se pudo iniciar sesión con GitHub. Probá de nuevo.");
  url.searchParams.delete("login");
  window.history.replaceState(null, "", url);
}

// Contexto: pregunta una sola vez "¿quién soy?" y lo comparte con toda la app
// (la barra superior y el editor), sin pasarlo componente por componente.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false; // si el componente se desmonta antes de la respuesta, la ignoramos
    fetchCurrentUser().then(({ mode, user }) => {
      if (cancelled) return;
      setState(user ? { status: "user", mode, user } : { status: "guest", mode });
    });
    showLoginErrorFromUrl();
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
      setState((current) =>
        current.status === "loading" ? current : { status: "guest", mode: current.mode },
      );
      toast.success("Cerraste sesión.");
    } catch {
      toast.error("No se pudo cerrar sesión. Probá de nuevo.");
    }
  }, []);

  return <AuthContext value={{ state, logout }}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth tiene que usarse dentro de <AuthProvider>");
  return value;
}
