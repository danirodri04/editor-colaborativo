import type { Metadata } from "next";
import { Geist_Mono, Montserrat } from "next/font/google";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";

import { AuthProvider } from "./components/AuthProvider";
import "./globals.css";

// Montserrat para la interfaz (elegida en el preset) y Geist Mono para el texto del editor.
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "Editor colaborativo",
  description: "Editor de texto colaborativo en tiempo real",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: next-themes cambia la clase de <html> antes de que cargue React.
    <html
      lang="es"
      className={`${montserrat.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {/* Toaster dentro de AuthProvider: así ya existe cuando este muestra un aviso. */}
          <AuthProvider>
            {children}
            <Toaster position="bottom-center" />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
