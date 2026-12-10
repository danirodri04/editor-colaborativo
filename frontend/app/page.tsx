import Editor from "./components/Editor";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-4xl font-semibold">Editor colaborativo - App de practica</h1>
      <Editor />
    </main>
  );
}