"use client";

import { RiGithubFill, RiLoginBoxLine, RiLogoutBoxRLine, RiTeamLine } from "@remixicon/react";
import Link from "next/link";
import type { MouseEvent } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";

import { type AppMode, displayNameFor, loginUrl } from "../lib/auth";
import { useAuth } from "./AuthProvider";

// Al hacer clic, completamos el link con la página actual para volver a ella después del login.
// (Se hace en el clic y no al dibujar, porque al dibujar en el servidor no se conoce la URL).
function addCurrentPage(mode: AppMode) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.href = loginUrl(mode, window.location.pathname);
  };
}

export default function UserMenu() {
  const { state, logout } = useAuth();

  if (state.status === "loading") {
    // Reserva el lugar para que la barra no "salte" cuando llega la respuesta.
    return <div className="size-8" aria-hidden />;
  }

  if (state.status === "guest" && state.mode === "empresa") {
    return (
      <a
        href={loginUrl("empresa", "/")}
        onClick={addCurrentPage("empresa")}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        <RiLoginBoxLine />
        Ingresar
      </a>
    );
  }

  if (state.status === "guest") {
    return (
      // Un link común (<a>) y no <Link>: el login sale de la app hacia la API y GitHub.
      <a
        href={loginUrl("portfolio", "/")}
        onClick={addCurrentPage("portfolio")}
        aria-label="Ingresar con GitHub"
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        <RiGithubFill />
        <span className="hidden sm:inline">Ingresar con GitHub</span>
      </a>
    );
  }

  const name = displayNameFor(state.user);
  return (
    <div className="flex items-center gap-1.5">
      <Avatar size="sm">
        {state.user.avatarUrl && <AvatarImage src={state.user.avatarUrl} alt="" />}
        <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      {/* En pantallas chicas el nombre no se ve, pero los lectores de pantalla lo leen. */}
      <span
        className="sr-only text-sm md:not-sr-only md:max-w-32 md:truncate"
        title={
          state.user.organization && state.mode === "empresa"
            ? `${state.user.login} · ${state.user.organization}`
            : `@${state.user.login}`
        }
      >
        {name}
      </span>
      {state.mode === "empresa" && state.user.role === "admin" && (
        <Link
          href="/admin"
          aria-label="Administrar usuarios"
          title="Administrar usuarios"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <RiTeamLine />
        </Link>
      )}
      <Button variant="ghost" size="icon-sm" onClick={logout} aria-label="Cerrar sesión">
        <RiLogoutBoxRLine />
      </Button>
    </div>
  );
}
