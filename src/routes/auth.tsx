import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "../integrations/supabase/client";
import { lovable } from "../integrations/lovable";
import { BrandMark } from "../components/Brand";
import { ArrowRight, Mail, Lock, AlertCircle, Eye, EyeOff } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Enlist — IRONCLAD" },
      { name: "description", content: "Sign in to your IRONCLAD operator account." },
    ],
  }),
  component: Auth,
});

function Auth() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(!!data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      setHasSession(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Imperatively redirect once a session is confirmed — rendering
  // <Navigate> on every render triggers a router update loop.
  useEffect(() => {
    if (hasSession) {
      nav({ to: "/home", replace: true });
    }
  }, [hasSession, nav]);

  if (hasSession) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "signup") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords don't match.");
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/home` },
        });
        if (err) throw err;
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      }
      nav({ to: "/home" });
    } catch (e: any) {
      setError(e?.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    if (googleBusy || busy) return;
    setError(null);
    setGoogleBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/home`,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      // Tokens already set — let session listener route us.
    } catch (e: any) {
      setError(e?.message || "Google sign-in failed.");
      setGoogleBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col px-6 py-10 relative overflow-hidden">
      <div
        className="absolute inset-0 -z-10 opacity-60"
        style={{
          background:
            "radial-gradient(600px 400px at 50% 0%, oklch(0.72 0.20 55 / 0.18), transparent 70%)",
        }}
      />
      <BrandMark />

      <div className="flex-1 flex flex-col justify-center">
        <div className="text-stencil text-xs mb-4" style={{ color: "var(--color-ember)" }}>
          {mode === "signup" ? "Initiation" : "Re-entry"}
        </div>
        <h1 className="text-display text-4xl leading-[1.05]">
          {mode === "signup" ? (
            <>Enlist.<br /><span style={{ color: "var(--color-ember)" }}>Hold the line.</span></>
          ) : (
            <>Welcome back.<br /><span style={{ color: "var(--color-ember)" }}>Lock in.</span></>
          )}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Your account. Your data. No one else sees it.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-3">
          <label className="block">
            <div className="text-stencil text-[10px] text-muted-foreground mb-1.5 flex items-center gap-1.5">
              <Mail size={11} /> Email
            </div>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
              placeholder="operator@ironclad.app"
            />
          </label>
          <label className="block">
            <div className="text-stencil text-[10px] text-muted-foreground mb-1.5 flex items-center gap-1.5">
              <Lock size={11} /> Password
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full card-iron px-4 py-3 pr-12 outline-none focus:ember-glow text-base"
                placeholder="Min 8 characters"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground active:scale-95 transition"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          {mode === "signup" && (
            <label className="block">
              <div className="text-stencil text-[10px] text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Lock size={11} /> Confirm Password
              </div>
              <div className="relative">
                <input
                  type={showConfirm ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full card-iron px-4 py-3 pr-12 outline-none focus:ember-glow text-base"
                  placeholder="Re-enter password"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground active:scale-95 transition"
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          )}

          {error && (
            <div
              className="flex items-center gap-2 text-[11px] text-mono px-3 py-2 rounded-lg"
              style={{
                background: "oklch(0.30 0.15 25 / 0.18)",
                color: "oklch(0.85 0.15 30)",
                border: "1px solid oklch(0.55 0.20 25 / 0.4)",
              }}
            >
              <AlertCircle size={12} /> {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full mt-2 flex items-center justify-between rounded-2xl px-6 py-5 ember-glow disabled:opacity-50"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-sm">
              {busy ? "Standby…" : mode === "signup" ? "Begin Initiation" : "Sign In"}
            </span>
            <ArrowRight size={20} strokeWidth={2.5} />
          </button>
        </form>

        <div className="mt-5 flex items-center gap-3">
          <div className="h-px flex-1" style={{ background: "oklch(0.30 0.01 270 / 0.6)" }} />
          <span className="text-stencil text-[10px] text-muted-foreground">Or continue with</span>
          <div className="h-px flex-1" style={{ background: "oklch(0.30 0.01 270 / 0.6)" }} />
        </div>

        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={googleBusy || busy}
          className="mt-4 w-full flex items-center justify-center gap-3 rounded-2xl px-6 py-4 card-iron disabled:opacity-50 active:scale-[0.99] transition"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
            <path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.997 8.997 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"/>
            <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.167 6.656 3.58 9 3.58z"/>
          </svg>
          <span className="text-stencil text-sm text-foreground">
            {googleBusy ? "Connecting…" : "Continue with Google"}
          </span>
        </button>

        <button
          onClick={() => {
            setError(null);
            setMode((m) => (m === "signup" ? "signin" : "signup"));
          }}
          className="mt-6 text-center text-mono text-xs text-muted-foreground hover:text-foreground"
        >
          {mode === "signup" ? "Already enlisted? Sign in." : "New operator? Enlist."}
        </button>
      </div>

      <p className="mt-4 text-center text-[11px] text-mono text-muted-foreground">
        v1.0 — built for operators
      </p>
    </div>
  );
}
