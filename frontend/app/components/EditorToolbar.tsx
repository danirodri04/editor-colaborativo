"use client";

import { Toolbar } from "@base-ui/react/toolbar";
import {
  type RemixiconComponentType,
  RiBold,
  RiCodeLine,
  RiDoubleQuotesL,
  RiH1,
  RiH2,
  RiItalic,
  RiListOrdered2,
  RiListUnordered,
} from "@remixicon/react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Fragment, type KeyboardEvent, useSyncExternalStore } from "react";

import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import {
  activeFormats,
  ariaShortcut,
  FORMAT_GROUPS,
  type FormatId,
  isMacPlatform,
  shortcutLabel,
} from "../lib/formatting";

const ICONS: Record<FormatId, RemixiconComponentType> = {
  bold: RiBold,
  italic: RiItalic,
  code: RiCodeLine,
  heading1: RiH1,
  heading2: RiH2,
  bulletList: RiListUnordered,
  orderedList: RiListOrdered2,
  blockquote: RiDoubleQuotesL,
};

// ¿Es una Mac? Solo se sabe en el navegador; en el servidor se asume que no (muestra "Ctrl").
function useIsMac() {
  return useSyncExternalStore(
    () => () => {},
    () => isMacPlatform(navigator.platform),
    () => false,
  );
}

// Inicio / Fin: primer y último botón (lo pide el patrón de barra accesible). Las flechas ya
// las maneja Toolbar de Base UI, pero su Toolbar no activa Inicio / Fin.
function handleHomeEnd(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Home" && event.key !== "End") return;
  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button");
  const target = event.key === "Home" ? buttons[0] : buttons[buttons.length - 1];
  if (!target) return;
  event.preventDefault();
  target.focus();
}

type EditorToolbarProps = {
  editor: Editor;
  // id del área de texto que controla la barra (aria-controls).
  controls: string;
};

// Barra de formato: un solo punto de tabulación; con las flechas se pasa de un botón a otro.
export default function EditorToolbar({ editor, controls }: EditorToolbarProps) {
  const isMac = useIsMac();
  // Se recalcula con cada cambio del editor (mover el cursor, escribir, cambios remotos)
  // y solo vuelve a dibujar la barra si cambió algún botón activo.
  const active = useEditorState({ editor, selector: ({ editor }) => activeFormats(editor) });

  return (
    <TooltipProvider delay={400}>
      <Toolbar.Root
        aria-label="Formato del texto"
        aria-controls={controls}
        onKeyDown={handleHomeEnd}
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-2 py-1.5 [scrollbar-width:none]"
      >
        {FORMAT_GROUPS.map((group, index) => (
          <Fragment key={group.label}>
            {index > 0 && (
              <Toolbar.Separator className="mx-1 h-5 w-px shrink-0 border-l border-border" />
            )}
            <Toolbar.Group aria-label={group.label} className="flex shrink-0 items-center gap-0.5">
              {group.actions.map((action) => {
                const Icon = ICONS[action.id];
                const shortcut = shortcutLabel(action.shortcut, isMac);
                return (
                  <Tooltip key={action.id}>
                    <TooltipTrigger
                      render={
                        <Toolbar.Button
                          render={
                            <Toggle
                              size="sm"
                              pressed={active?.[action.id] ?? false}
                              onPressedChange={() => action.run(editor)}
                              // Activo: fondo ámbar (5:1 contra la hoja en modo claro). En oscuro el
                              // ámbar da 2.45:1, así que se suma un borde claro (WCAG pide 3:1).
                              aria-label={action.label}
                              aria-keyshortcuts={ariaShortcut(action.shortcut, isMac)}
                              className="px-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:h-10 pointer-coarse:min-w-10 dark:aria-pressed:ring-1 dark:aria-pressed:ring-primary-foreground dark:aria-pressed:ring-inset"
                            />
                          }
                        />
                      }
                    >
                      <Icon aria-hidden="true" />
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {action.label} <span className="opacity-70">{shortcut}</span>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </Toolbar.Group>
          </Fragment>
        ))}
      </Toolbar.Root>
    </TooltipProvider>
  );
}
