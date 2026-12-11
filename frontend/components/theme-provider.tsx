"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

// Envuelve la app para poder cambiar entre modo claro y oscuro.
// next-themes agrega o quita la clase "dark" en <html> y recuerda la elección.
export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props} />;
}
