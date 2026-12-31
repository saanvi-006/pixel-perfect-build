import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, BookOpen, Sparkles } from "lucide-react";

import { Showcase } from "@/components/Showcase";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, getStoredToken, login, signUp, storeAuthSession } from "@/lib/api";

type AuthMode = "login" | "signup";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PrepNest — learn with clarity" },
      {
        name: "description",
        content:
          "A calm study workspace for learning from your sources, explaining ideas, and remembering what matters.",
      },
      { property: "og:title", content: "PrepNest — learn with clarity" },
      {
        property: "og:description",
        content:
          "A calm study workspace for learning from your sources, explaining ideas, and remembering what matters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate({ from: "/" });
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(getStoredToken() !== null), []);

  return (
    <main className="landing-page home">
      <header className="site-header page-frame">
        <Link to="/" className="brand-link" aria-label="PrepNest home">
          <span className="brand-mark" aria-hidden="true">
            <BookOpen size={19} strokeWidth={1.8} />
          </span>
          <span>PrepNest</span>
        </Link>
        {signedIn ? (
          <Button asChild className="button-primary button-small">
            <Link to="/app" search={{ view: "new" }}>
              Open your study space <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <nav className="header-actions" aria-label="Account">
            <Button className="button-quiet" variant="ghost" onClick={() => setAuthMode("login")}>
              Log In
            </Button>
            <Button className="button-primary button-small" onClick={() => setAuthMode("signup")}>
              Sign Up <ArrowUpRight size={16} aria-hidden="true" />
            </Button>
          </nav>
        )}
      </header>

      <section className="hero-section page-frame" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-dot" /> A thoughtful study workspace
          </p>
          <h1 id="hero-title">
            Learn with clarity.
            <br />
            <em>Remember what matters.</em>
          </h1>
          <p className="hero-description">
            Paste your notes. Ask questions, explain ideas back, then test yourself.
          </p>
          <div className="hero-actions">
            <Button
              className="button-primary button-large"
              onClick={() =>
                signedIn
                  ? void navigate({ to: "/app", search: { view: "new" } })
                  : setAuthMode("signup")
              }
            >
              {signedIn ? "Continue studying" : "Start studying"}{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
            {!signedIn && (
              <Button className="button-text" variant="ghost" onClick={() => setAuthMode("login")}>
                I already have an account
              </Button>
            )}
          </div>
        </div>

        <Showcase />
      </section>

      <p className="home-footnote page-frame">
        <Sparkles size={14} aria-hidden="true" /> Study text submitted for AI features is sent to
        the configured Gemini API.
      </p>

      <AuthDialog mode={authMode} onModeChange={setAuthMode} />
    </main>
  );
}

function AuthDialog({
  mode,
  onModeChange,
}: {
  mode: AuthMode | null;
  onModeChange: (mode: AuthMode | null) => void;
}) {
  const navigate = useNavigate({ from: "/" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setError(null);
  }, [mode]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const session =
        mode === "signup"
          ? await signUp({ email, password, display_name: displayName })
          : await login({ email, password });
      storeAuthSession(session);
      onModeChange(null);
      void navigate({ to: "/app", search: { view: "new" } });
    } catch (caught) {
      setError(authErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) onModeChange(null);
      }}
    >
      <DialogContent className="auth-dialog">
        <DialogHeader className="auth-dialog-header">
          <span className="dialog-mark" aria-hidden="true">
            <BookOpen size={20} />
          </span>
          <DialogTitle className="auth-title">
            {mode === "signup" ? "Make a little room to learn" : "Welcome back"}
          </DialogTitle>
          <DialogDescription className="auth-description">
            {mode === "signup"
              ? "Create your study space and begin with one clear step."
              : "Pick up your study rhythm where you left it."}
          </DialogDescription>
        </DialogHeader>
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="field-label" htmlFor="display-name">
              Display name
              <input
                id="display-name"
                name="display_name"
                autoComplete="name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                required
                maxLength={80}
                className="auth-input"
              />
            </label>
          )}
          <label className="field-label" htmlFor="email">
            Email address
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              className="auth-input"
            />
          </label>
          <label className="field-label" htmlFor="password">
            Password
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={mode === "signup" ? 8 : undefined}
              aria-describedby={mode === "signup" ? "password-hint" : undefined}
              className="auth-input"
            />
            {mode === "signup" && (
              <span className="field-hint" id="password-hint">
                At least 8 characters
              </span>
            )}
          </label>
          {error && (
            <p className="form-error" role="alert" aria-live="polite">
              {error}
            </p>
          )}
          <Button className="button-primary button-submit" type="submit" disabled={submitting}>
            {submitting ? "One moment…" : mode === "signup" ? "Create account" : "Log In"}
            {!submitting && <ArrowRight size={16} aria-hidden="true" />}
          </Button>
        </form>
        <p className="auth-switch-copy">
          {mode === "signup" ? "Already have an account?" : "New to PrepNest?"}{" "}
          <button
            type="button"
            className="auth-switch-button"
            onClick={() => onModeChange(mode === "signup" ? "login" : "signup")}
          >
            {mode === "signup" ? "Log in" : "Create an account"}
          </button>
        </p>
      </DialogContent>
    </Dialog>
  );
}

function authErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  if (error.status === 401) return "That email and password combination didn’t match.";
  if (error.status === 409)
    return "An account with this email already exists. Try logging in instead.";
  if (error.status === 429) return "Too many attempts. Please try again in a minute.";
  if (error.status === 0)
    return "We couldn’t reach the service. Check your connection and try again.";
  return error.detail || "Something went wrong. Please try again.";
}
