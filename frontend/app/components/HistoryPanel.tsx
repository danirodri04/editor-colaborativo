"use client";

import type { HocuspocusProvider } from "@hocuspocus/provider";
import { RiHistoryLine, RiSave3Line } from "@remixicon/react";
import type { Editor, JSONContent } from "@tiptap/core";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import {
  fetchVersionContent,
  fetchVersions,
  formatVersionDate,
  KIND_LABELS,
  requestVersionSave,
  saveErrorMessage,
  type VersionSummary,
} from "../lib/history";
import { useAuth } from "./AuthProvider";
import VersionPreview from "./VersionPreview";

type HistoryPanelProps = {
  documentName: string;
  provider: HocuspocusProvider;
  editor: Editor;
};

type Busy = "saving" | "restoring" | null;

// Panel lateral con el historial: lista, vista previa, "Guardar versión" y "Restaurar".
// Guardar y restaurar son solo para usuarios con sesión; los invitados pueden mirar.
export default function HistoryPanel({ documentName, provider, editor }: HistoryPanelProps) {
  const { state } = useAuth();
  const signedIn = state.status === "user";

  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<VersionSummary | null>(null);
  const [preview, setPreview] = useState<JSONContent | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  // Si se eligen dos versiones rápido, solo vale la respuesta de la última.
  const lastSelection = useRef(0);

  async function loadVersions() {
    setLoadError(false);
    try {
      setVersions(await fetchVersions(documentName));
    } catch {
      setLoadError(true);
    }
  }

  function handleOpenChange(open: boolean) {
    if (open) {
      void loadVersions();
    } else {
      setSelected(null);
      setPreview(null);
      setConfirming(false);
    }
  }

  async function selectVersion(version: VersionSummary) {
    setSelected(version);
    setPreview(null);
    setPreviewError(false);
    setConfirming(false);
    const ticket = ++lastSelection.current;
    try {
      const content = await fetchVersionContent(documentName, version.id);
      if (ticket === lastSelection.current) setPreview(content);
    } catch {
      if (ticket === lastSelection.current) setPreviewError(true);
    }
  }

  async function saveNow() {
    setBusy("saving");
    const result = await requestVersionSave(provider, "manual");
    setBusy(null);
    if (result.ok) {
      toast.success("Versión guardada.");
      void loadVersions();
    } else {
      toast.error(saveErrorMessage(result.error));
    }
  }

  async function restore() {
    if (!preview) return;
    // 1) La versión tiene que respetar el esquema del editor (si no, no se toca nada).
    try {
      editor.schema.nodeFromJSON(preview).check();
    } catch {
      toast.error("Esta versión está dañada y no se puede restaurar.");
      return;
    }
    setBusy("restoring");
    // 2) Copia de seguridad del estado actual. Sin copia, no se restaura.
    const backup = await requestVersionSave(provider, "before_restore");
    if (!backup.ok) {
      setBusy(null);
      toast.error(`No se restauró. ${saveErrorMessage(backup.error)}`);
      return;
    }
    // 3) Reemplaza el contenido: es un cambio más (todos lo ven al instante y se puede deshacer).
    editor.commands.setContent(preview);
    setBusy(null);
    setConfirming(false);
    toast.success("Versión restaurada. Si fue un error, deshacé con Ctrl+Z.");
    void loadVersions();
  }

  return (
    <Sheet onOpenChange={handleOpenChange}>
      <SheetTrigger
        render={<Button variant="ghost" size="sm" className="mx-1 shrink-0 gap-1.5" />}
      >
        <RiHistoryLine aria-hidden />
        <span className="sr-only sm:not-sr-only">Historial</span>
      </SheetTrigger>
      <SheetContent className="w-full gap-0 data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Historial de versiones</SheetTitle>
          <SheetDescription>
            Se guarda una versión automática cada 10 minutos de edición. Se conservan las últimas
            50.
          </SheetDescription>
          {signedIn ? (
            <Button
              size="sm"
              className="mt-2 self-start"
              onClick={saveNow}
              disabled={busy !== null}
            >
              <RiSave3Line aria-hidden />
              {busy === "saving" ? "Guardando versión…" : "Guardar versión ahora"}
            </Button>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Iniciá sesión con GitHub para guardar o restaurar versiones.
            </p>
          )}
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col">
          <section aria-label="Versiones" className="max-h-[40%] shrink-0 overflow-y-auto border-b p-2">
            {loadError && (
              <p role="alert" className="p-2 text-sm">
                No se pudo cargar el historial.{" "}
                <button type="button" className="underline" onClick={() => void loadVersions()}>
                  Reintentar
                </button>
              </p>
            )}
            {!loadError && versions === null && (
              <p className="p-2 text-sm text-muted-foreground">Cargando…</p>
            )}
            {versions?.length === 0 && (
              <p className="p-2 text-sm text-muted-foreground">
                Todavía no hay versiones de este documento.
              </p>
            )}
            {versions && versions.length > 0 && (
              <ul className="flex flex-col gap-0.5">
                {versions.map((version) => (
                  <li key={version.id}>
                    <button
                      type="button"
                      onClick={() => void selectVersion(version)}
                      aria-current={selected?.id === version.id ? "true" : undefined}
                      className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=true]:bg-muted aria-[current=true]:font-medium"
                    >
                      <span>{formatVersionDate(version.createdAt)}</span>
                      <span className="text-xs text-muted-foreground">
                        {KIND_LABELS[version.kind]}
                        {version.author && ` · ${version.author.name ?? version.author.login}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Vista previa" className="flex min-h-0 flex-1 flex-col">
            {!selected && (
              <p className="p-4 text-sm text-muted-foreground">
                Elegí una versión para ver cómo era.
              </p>
            )}
            {selected && previewError && (
              <p role="alert" className="p-4 text-sm">
                No se pudo abrir esta versión.
              </p>
            )}
            {selected && !preview && !previewError && (
              <p className="p-4 text-sm text-muted-foreground">Cargando vista previa…</p>
            )}
            {selected && preview && (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <VersionPreview content={preview} />
                </div>
                {signedIn && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2 border-t p-3">
                    {confirming ? (
                      <>
                        <p className="w-full text-sm">
                          Se reemplaza el contenido actual para todos. Antes se guarda una copia.
                        </p>
                        <Button size="sm" onClick={restore} disabled={busy !== null}>
                          {busy === "restoring" ? "Restaurando…" : "Sí, restaurar"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirming(false)}
                          disabled={busy !== null}
                        >
                          Cancelar
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
                        Restaurar esta versión
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
