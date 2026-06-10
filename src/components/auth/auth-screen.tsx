import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";

type Mode = "login" | "register" | "forgot";

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const { signIn, signUp, resetPassword } = useAuth();

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setMessage("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await signIn(email, password);
        if (error) throw error;
      } else if (mode === "register") {
        const { error } = await signUp(email, password);
        if (error) throw error;
        setMessage("Revisá tu correo para confirmar tu cuenta.");
      } else {
        const { error } = await resetPassword(email);
        if (error) throw error;
        setMessage("Te enviamos un link para restablecer tu contraseña.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error inesperado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[linear-gradient(180deg,#f8fafc,#f3f6fb_55%,#eef2f7)] px-4">
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-8 text-center">
          <span className="text-2xl font-bold tracking-tight text-slate-900">Esfera360</span>
          <p className="mt-1 text-sm text-slate-500">Editor de recorridos virtuales 360°</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-slate-200 bg-white/95 px-8 py-7 shadow-[0_24px_48px_rgba(148,163,184,0.18)] backdrop-blur-xl">

          {mode === "forgot" ? (
            <div className="mb-5">
              <button
                type="button"
                className="text-xs text-slate-500 hover:text-slate-700"
                onClick={() => switchMode("login")}
              >
                ← Volver al inicio de sesión
              </button>
              <h2 className="mt-3 text-base font-semibold text-slate-800">Recuperar contraseña</h2>
              <p className="mt-1 text-sm text-slate-400">Te enviamos un link a tu correo.</p>
            </div>
          ) : (
            <div className="mb-5 flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm">
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium transition ${
                  mode === "login"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => switchMode("login")}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium transition ${
                  mode === "register"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => switchMode("register")}
              >
                Registrarse
              </button>
            </div>
          )}

          <form onSubmit={submit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-600">Correo electrónico</label>
              <Input
                type="email"
                required
                autoComplete="email"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {mode !== "forgot" && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-slate-600">Contraseña</label>
                <Input
                  type="password"
                  required
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}

            {error && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-600">
                {message}
              </p>
            )}

            <Button type="submit" disabled={loading} className="mt-1 w-full justify-center">
              {loading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : mode === "login" ? (
                "Iniciar sesión"
              ) : mode === "register" ? (
                "Crear cuenta"
              ) : (
                "Enviar link de recuperación"
              )}
            </Button>

            {mode === "login" && (
              <button
                type="button"
                className="mt-1 text-center text-xs text-slate-400 hover:text-slate-600"
                onClick={() => switchMode("forgot")}
              >
                ¿Olvidaste tu contraseña?
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
