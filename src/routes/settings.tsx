import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Preferences } from "@/components/workspace/Preferences";
import {
  ApiError,
  changePassword,
  clearAuthSession,
  deleteAccount,
  exportData,
  getSettings,
  getStoredToken,
  logout,
  updateSettings,
  type Settings,
} from "@/lib/api";
import { applyPreferences } from "@/lib/preferences";
import { clearAllStudyStorage } from "@/lib/study-storage";

export const Route = createFileRoute("/settings")({
  ssr: false,
  beforeLoad: () => {
    if (!getStoredToken()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Settings — PrepNest" }] }),
  component: SettingsPage,
});

const explain = (e: unknown) =>
  e instanceof ApiError
    ? e.status === 401
      ? "That current password isn’t right."
      : e.detail
    : "Something went wrong.";

function SettingsPage() {
  const navigate = useNavigate({ from: "/settings" });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    getSettings()
      .then((s) => {
        setSettings(s);
        setName(s.display_name);
        applyPreferences(s);
      })
      .catch((e) => setNotice({ text: explain(e), isError: true }));
  }, []);

  const attempt = (task: () => Promise<unknown>, done: string) => {
    setNotice(null);
    task()
      .then(() => setNotice({ text: done, isError: false }))
      .catch((e) => setNotice({ text: explain(e), isError: true }));
  };
  const leave = () => void navigate({ to: "/", replace: true });

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const next = String(data.get("next"));
    if (next !== data.get("again")) {
      setNotice({ text: "The new passwords don’t match.", isError: true });
      return;
    }
    attempt(async () => {
      await changePassword(String(data.get("current")), next);
      form.reset();
    }, "Password changed.");
  }

  function submitDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    deleteAccount(password)
      .then(() => {
        clearAuthSession();
        clearAllStudyStorage();
        leave();
      })
      .catch((e) => setDeleteError(explain(e)));
  }
  const card = "space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5";

  return (
    <main className="min-h-svh bg-background text-foreground">
      <div className="view-enter mx-auto max-w-2xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
        <Link
          to="/app"
          search={{ view: "new" }}
          className="inline-flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to Workspace
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        {notice && (
          <p
            role={notice.isError ? "alert" : "status"}
            className={
              notice.isError
                ? "form-error view-enter sticky top-0 z-10"
                : "view-enter sticky top-0 z-10 rounded-lg border border-border bg-background/95 px-3 py-2 text-sm font-medium backdrop-blur-sm"
            }
          >
            {notice.text}
          </p>
        )}
        {settings && (
          <>
            <section className={card}>
              <h2 className="font-semibold">Account</h2>
              <p className="break-words text-sm text-muted-foreground">Email: {settings.email}</p>
              <label className="block text-sm font-medium" htmlFor="settings-display-name">
                Display name
                <input
                  id="settings-display-name"
                  name="display_name"
                  className="auth-input mt-1"
                  value={name}
                  maxLength={100}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={!name.trim()}
                  onClick={() => {
                    const trimmed = name.trim();
                    attempt(async () => {
                      const updated = await updateSettings({ display_name: trimmed });
                      setSettings(updated);
                      setName(updated.display_name);
                    }, "Name saved.");
                  }}
                >
                  Save name
                </Button>
                <Button variant="outline" onClick={() => void logout().then(leave)}>
                  Log Out
                </Button>
              </div>
            </section>
            <section className={card}>
              <h2 className="font-semibold">Personalisation</h2>
              <Preferences settings={settings} onChange={setSettings} />
            </section>
            <form className={card} onSubmit={submitPassword}>
              <h2 className="font-semibold">Security</h2>
              <label className="block" htmlFor="current-password">
                Current password
                <input
                  id="current-password"
                  name="current"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="auth-input mt-1"
                />
              </label>
              <label className="block" htmlFor="new-password">
                New password (8 or more characters)
                <input
                  id="new-password"
                  name="next"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  className="auth-input mt-1"
                />
              </label>
              <label className="block" htmlFor="confirm-password">
                New password again
                <input
                  id="confirm-password"
                  name="again"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="auth-input mt-1"
                />
              </label>
              <Button type="submit">Change password</Button>
            </form>
            <section className={card}>
              <h2 className="font-semibold">Your data</h2>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => attempt(exportData, "Data downloaded.")}>
                  Download my data
                </Button>
                <Button variant="destructive" onClick={() => setDeleting(true)}>
                  Delete account
                </Button>
              </div>
            </section>
          </>
        )}
      </div>
      <Dialog
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          if (open) setDeleteError("");
        }}
      >
        <DialogContent>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            Your notes, chats and quizzes are removed. This can’t be undone.
          </DialogDescription>
          <form className="space-y-3" onSubmit={submitDelete}>
            <label className="block" htmlFor="delete-account-password">
              Password
              <input
                id="delete-account-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="auth-input mt-1"
              />
            </label>
            {deleteError && (
              <p role="alert" className="form-error">
                {deleteError}
              </p>
            )}
            <Button type="submit" variant="destructive">
              Delete permanently
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
