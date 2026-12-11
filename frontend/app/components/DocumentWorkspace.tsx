"use client";

import { useState } from "react";

import type { ConnectedUser } from "../lib/user";
import AppHeader from "./AppHeader";
import ConnectedUsers from "./ConnectedUsers";
import CopyLinkButton from "./CopyLinkButton";
import Editor from "./Editor";
import ThemeToggle from "./ThemeToggle";

type DocumentWorkspaceProps = {
  documentName: string;
};

// Une la barra superior con el editor: el editor avisa quién está conectado
// y la barra lo muestra.
export default function DocumentWorkspace({ documentName }: DocumentWorkspaceProps) {
  const [users, setUsers] = useState<ConnectedUser[]>([]);

  return (
    <>
      <AppHeader>
        <ConnectedUsers users={users} />
        <CopyLinkButton />
        <ThemeToggle />
      </AppHeader>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
        <div className="h-[calc(100vh-7rem)] overflow-hidden rounded-xl border bg-card shadow-sm">
          <Editor documentName={documentName} onUsersChange={setUsers} />
        </div>
      </main>
    </>
  );
}
