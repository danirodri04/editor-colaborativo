import AppHeader from "../components/AppHeader";
import LoginForm from "../components/LoginForm";
import ThemeToggle from "../components/ThemeToggle";

export const metadata = { title: "Ingresar · Editor colaborativo" };

// Página de login con usuario y contraseña (modo empresa). Es estática: el formulario se
// encarga de todo en el navegador.
export default function LoginPage() {
  return (
    <>
      <AppHeader>
        <ThemeToggle />
      </AppHeader>
      <main className="flex flex-1 flex-col items-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Ingresar</h1>
            <p className="text-sm text-muted-foreground">
              Con el usuario y la contraseña que te dio el administrador de tu empresa.
            </p>
          </div>
          <LoginForm />
        </div>
      </main>
    </>
  );
}
