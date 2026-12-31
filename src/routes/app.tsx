import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  BookOpen,
  Check,
  Library as LibraryIcon,
  LogOut,
  PanelLeft,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/workspace/ConfirmDialog";
import { Library } from "@/components/workspace/Library";
import { Chat } from "@/components/workspace/Chat";
import { NewSession } from "@/components/workspace/NewSession";
import {
  ApiError,
  createConversation,
  deleteChat,
  deleteSource,
  getCurrentUser,
  getSettings,
  getStoredToken,
  listChats,
  listSources,
  logout,
  renameChat,
  type AuthUser,
  type Conversation,
  type Settings,
  type Source,
} from "@/lib/api";
import { applyPreferences } from "@/lib/preferences";
import { removeChatDraft } from "@/lib/study-storage";

export const Route = createFileRoute("/app")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    view: typeof search["view"] === "string" ? search["view"] : "new",
  }),
  beforeLoad: () => {
    if (!getStoredToken()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Your study space — PrepNest" }] }),
  component: Workspace,
});

function Workspace() {
  const navigate = useNavigate({ from: "/app" });
  const { view } = Route.useSearch();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [chats, setChats] = useState<Conversation[]>([]);
  const [query, setQuery] = useState("");
  const [doomedSource, setDoomedSource] = useState<Source | null>(null);
  const [doomedChat, setDoomedChat] = useState<Conversation | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [sidebar, setSidebar] = useState(() => window.innerWidth >= 768);
  const [error, setError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const fail = (e: unknown) =>
    setError(e instanceof ApiError ? e.detail : "Something went wrong. Try again.");

  const load = useCallback(() => {
    setError("");
    Promise.all([getCurrentUser(), getSettings(), listSources(), listChats()])
      .then(([u, s, list, history]) => {
        setChats(history.sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
        setUser(u);
        setSettings(s);
        setSources(list);
        applyPreferences(s);
      })
      .catch(fail);
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    if (!sidebar) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !editingId && window.innerWidth < 768) {
        setSidebar(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebar, editingId]);

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  const cancelRename = (restoreFocusFor?: string) => {
    setEditingId(null);
    setDraftTitle("");
    setRenameError("");
    if (restoreFocusFor) {
      requestAnimationFrame(() => renameTriggerRefs.current[restoreFocusFor]?.focus());
    }
  };

  async function removeSource(source: Source) {
    // DELETE /api/sources/{id} cascades to its chats, quizzes, and flashcards on the backend.
    await deleteSource(source.id);
    const removedChatIds = new Set(chats.filter((c) => c.source_id === source.id).map((c) => c.id));
    removedChatIds.forEach(removeChatDraft);
    setSources((list) => list.filter((s) => s.id !== source.id));
    setChats((list) => list.filter((c) => c.source_id !== source.id));
    if (removedChatIds.has(view)) {
      void navigate({ search: { view: "new" } });
    }
    if (editingId && removedChatIds.has(editingId)) {
      cancelRename();
    }
    setDoomedSource(null);
  }

  async function removeChat(chat: Conversation) {
    await deleteChat(chat.id);
    removeChatDraft(chat.id);
    setChats((list) => list.filter((x) => x.id !== chat.id));
    if (view === chat.id) {
      void navigate({ search: { view: "new" } });
    }
    if (editingId === chat.id) {
      cancelRename();
    }
    setDoomedChat(null);
  }

  if (!user || !settings) {
    return (
      <main className="app-loading" aria-live="polite">
        <p>{error || "Opening your study space…"}</p>
        {error && <Button onClick={load}>Try again</Button>}
      </main>
    );
  }

  const choose = (next: string) => {
    void navigate({ search: { view: next } });
    if (window.innerWidth < 768) setSidebar(false);
  };
  const addChat = (c: Conversation) => {
    setChats((list) => [c, ...list]);
    choose(c.id);
  };
  const chatOn = (s: Source) => void createConversation(s.id, "tutor").then(addChat).catch(fail);
  const name = settings.display_name || user.display_name;
  const open = chats.find((c) => c.id === view);
  const titleOf = (c: Conversation) =>
    c.title || sources.find((s) => s.id === c.source_id)?.title || "Untitled chat";

  function startRename(chat: Conversation) {
    setEditingId(chat.id);
    setDraftTitle(titleOf(chat));
    setRenameError("");
  }

  async function saveRename(chat: Conversation) {
    if (renaming) return;
    const nextTitle = draftTitle.trim();
    if (!nextTitle) {
      setRenameError("Chat name can’t be empty.");
      renameInputRef.current?.focus();
      return;
    }
    if (nextTitle === titleOf(chat)) {
      cancelRename(chat.id);
      return;
    }
    setRenaming(true);
    setRenameError("");
    try {
      const updated = await renameChat(chat.id, nextTitle);
      setChats((list) =>
        list.map((c) =>
          c.id === chat.id ? { ...c, ...updated, title: updated.title || nextTitle } : c,
        ),
      );
      cancelRename(chat.id);
    } catch (e) {
      setRenameError(e instanceof ApiError ? e.detail : "Couldn’t rename chat. Try again.");
      renameInputRef.current?.focus();
    } finally {
      setRenaming(false);
    }
  }

  const trimmedQuery = query.trim().toLowerCase();
  const filteredChats = trimmedQuery
    ? chats.filter((c) => titleOf(c).toLowerCase().includes(trimmedQuery))
    : chats;

  const item =
    "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-background aria-[current=true]:bg-background aria-[current=true]:font-medium";
  const iconButton =
    "shrink-0 cursor-pointer rounded-md p-1.5 text-muted-foreground opacity-75 transition-opacity hover:bg-background group-hover:opacity-100 focus:opacity-100";
  const menuButton = (
    <button
      type="button"
      className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label="Toggle sidebar"
      aria-expanded={sidebar}
      onClick={() => setSidebar((prev) => !prev)}
    >
      <PanelLeft size={18} />
    </button>
  );

  return (
    <main className="flex h-svh overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-20 bg-foreground/25 backdrop-blur-[1px] transition-opacity duration-300 ease-out md:hidden ${sidebar ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setSidebar(false)}
      />
      <aside
        aria-label="Sidebar"
        aria-hidden={!sidebar}
        inert={!sidebar}
        className={`sidebar-shell fixed inset-y-0 left-0 z-30 w-72 max-w-[85vw] shrink-0 overflow-hidden border-r border-border bg-card shadow-xl md:static md:z-auto md:max-w-none md:shadow-none ${
          sidebar
            ? "visible translate-x-0 opacity-100 md:w-64 md:border-r md:opacity-100"
            : "pointer-events-none invisible -translate-x-full opacity-0 md:pointer-events-none md:invisible md:w-0 md:translate-x-0 md:border-r-0 md:opacity-0"
        }`}
      >
        <div className="flex h-full w-72 max-w-[85vw] flex-col gap-1 p-2.5 md:w-64">
          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <Link
              to="/"
              className="flex min-w-0 items-center gap-2 p-1 text-base font-semibold tracking-tight"
            >
              <BookOpen size={19} className="shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">PrepNest</span>
            </Link>
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setSidebar(false)}
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground md:hidden"
            >
              <X size={18} />
            </button>
          </div>
          <button
            type="button"
            className={item}
            aria-current={view === "new"}
            onClick={() => choose("new")}
          >
            <Plus size={17} aria-hidden="true" /> New chat
          </button>
          <button
            type="button"
            className={item}
            aria-current={view === "library"}
            onClick={() => choose("library")}
          >
            <LibraryIcon size={17} aria-hidden="true" /> Library
          </button>
          <div className="relative mt-2">
            <input
              ref={searchRef}
              id="chat-search"
              name="chat_search"
              aria-label="Search chats"
              placeholder="Search chats"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 pr-8 text-sm outline-none focus:border-ring"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                title="Clear search"
                onClick={() => {
                  setQuery("");
                  searchRef.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <h2 className="px-2.5 pt-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Chats
          </h2>
          <ul className="flex-1 space-y-0.5 overflow-y-auto py-1">
            {!chats.length && (
              <li className="px-2.5 text-sm text-muted-foreground">Your chats will appear here.</li>
            )}
            {chats.length > 0 && filteredChats.length === 0 && (
              <li className="space-y-2 px-2.5 py-3 text-center text-sm text-muted-foreground">
                <p>No matching chats</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                >
                  Clear search
                </Button>
              </li>
            )}
            {filteredChats.map((c) => {
              const title = titleOf(c);
              if (editingId === c.id) {
                return (
                  <li key={c.id} className="rounded-lg bg-background p-1.5">
                    <form
                      className="space-y-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveRename(c);
                      }}
                    >
                      <div className="flex items-center gap-1">
                        <input
                          ref={renameInputRef}
                          id="rename-chat-input"
                          name="chat_title"
                          aria-label="Rename chat"
                          value={draftTitle}
                          maxLength={200}
                          disabled={renaming}
                          onChange={(e) => {
                            setDraftTitle(e.target.value);
                            if (renameError) setRenameError("");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              cancelRename(c.id);
                            }
                          }}
                          className="min-w-0 flex-1 rounded-md border border-ring bg-card px-2 py-1 text-sm outline-none disabled:opacity-60"
                        />
                        <button
                          type="submit"
                          aria-label="Save chat name"
                          title="Save"
                          disabled={renaming}
                          className="shrink-0 cursor-pointer rounded-md p-1.5 text-primary hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Cancel rename"
                          title="Cancel"
                          disabled={renaming}
                          onClick={() => cancelRename(c.id)}
                          className="shrink-0 cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                      {renameError && (
                        <p role="alert" className="px-1 text-xs text-destructive">
                          {renameError}
                        </p>
                      )}
                    </form>
                  </li>
                );
              }
              return (
                <li key={c.id} className="group flex items-center gap-0.5">
                  <button
                    type="button"
                    className={`${item} min-w-0 flex-1`}
                    aria-current={view === c.id}
                    onClick={() => choose(c.id)}
                  >
                    <span className="truncate">{title}</span>
                  </button>
                  <button
                    ref={(el) => {
                      renameTriggerRefs.current[c.id] = el;
                    }}
                    type="button"
                    aria-label={`Rename chat ${title}`}
                    title="Rename chat"
                    className={`${iconButton} hover:text-foreground`}
                    onClick={() => startRename(c)}
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete chat ${title}`}
                    title="Delete chat"
                    className={`${iconButton} hover:text-destructive`}
                    onClick={() => setDoomedChat(c)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto space-y-1 border-t border-border pt-2">
            <Link to="/settings" className={item}>
              <Settings2 size={17} aria-hidden="true" />
              <span>Settings</span>
            </Link>
            <div className="flex items-center gap-2 rounded-lg p-2">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-medium text-primary-foreground"
              >
                {name.slice(0, 1).toUpperCase()}
              </span>
              <span className="mr-auto min-w-0 text-sm">
                <span className="block truncate font-medium">{name}</span>
                <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
              </span>
              <button
                type="button"
                aria-label="Log Out"
                title="Log Out"
                className="shrink-0 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                onClick={() => void logout().then(() => navigate({ to: "/", replace: true }))}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <p role="alert" className="form-error mx-3 mt-2 shrink-0">
            {error}
          </p>
        )}
        {view === "library" ? (
          <Library
            menuButton={menuButton}
            sources={sources}
            onStudy={chatOn}
            onDelete={setDoomedSource}
          />
        ) : open ? (
          <Chat
            key={open.id}
            menuButton={menuButton}
            id={open.id}
            source={sources.find((s) => s.id === open.source_id)}
            onChanged={(patch) =>
              setChats((list) => list.map((c) => (c.id === open.id ? { ...c, ...patch } : c)))
            }
            onNewChat={() => {
              const source = sources.find((s) => s.id === open.source_id);
              if (source) chatOn(source);
            }}
          />
        ) : (
          <NewSession
            menuButton={menuButton}
            name={name}
            onCreated={(s, c) => {
              setSources((list) => [s, ...list.filter((x) => x.id !== s.id)]);
              addChat(c);
            }}
          />
        )}
      </div>
      <ConfirmDialog
        open={doomedSource !== null}
        title={`Delete “${doomedSource?.title ?? ""}”?`}
        description="This also deletes its chats, quizzes, and flashcards. This can’t be undone."
        confirmLabel="Delete source"
        onCancel={() => setDoomedSource(null)}
        onConfirm={async () => {
          if (doomedSource) await removeSource(doomedSource);
        }}
      />
      <ConfirmDialog
        open={doomedChat !== null}
        title={`Delete “${doomedChat ? titleOf(doomedChat) : ""}”?`}
        description="This chat and its messages will be permanently deleted. This can’t be undone."
        confirmLabel="Delete chat"
        onCancel={() => setDoomedChat(null)}
        onConfirm={async () => {
          if (doomedChat) await removeChat(doomedChat);
        }}
      />
    </main>
  );
}
