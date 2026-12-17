"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  LogOut,
  LayoutDashboard,
  BookOpen,
  NotebookPen,
  Tags,
  Boxes,
  Images,
  MessagesSquare,
  Users,
  Plug,
  Settings2,
  PanelsTopLeft,
  Sun,
  Moon,
  Clock,
  Command,
  Archive,
  ChartNoAxesCombined,
  Ship,
} from "lucide-react";
import { Scenery, IconTile, Published } from "./scenery";
import { Pixel } from "@/components/lake/frame";
import { NewPost } from "./new-post";
import {
  NavSignal,
  swapLayout,
  useRouteMotion,
} from "@/components/layout/motion";
const pages = [
  ["", "工作台", LayoutDashboard, 2],
  ["posts", "文章", BookOpen, 1],
  ["notes", "短记", NotebookPen, -1],
  ["projects", "作品", Boxes, 4],
  ["categories", "文章分类", Tags, -1],
  ["media", "素材库", Images, -1],
  ["feedback", "反馈", MessagesSquare, 3],
  ["users", "用户管理", Users, -1],
  ["home", "首页定制", PanelsTopLeft, -1],
  ["lake", "星落湖", Ship, -1],
  ["settings", "网站设置", Settings2, -1],
  ["mcp", "MCP 连接", Plug, -1],
  ["transfer", "导入导出", Archive, -1],
  ["insights", "数据分析", ChartNoAxesCombined, -1],
] as const;
const themes = ["夜间", "日间", "自动"] as const;
import { Button } from "@/components/ui/button";
import { adminApi, message } from "./api";

const PendingContext = createContext((_count: number) => {});
// The dashboard already queried the counter for its summary tile.
export function PendingSync({ count }: { count: number }) {
  const update = useContext(PendingContext);
  useEffect(() => update(count), [update, count]);
  return null;
}

const DirtyContext = createContext({
  dirty: false,
  setDirty: (_value: boolean) => {},
});
export const useUnsavedChanges = () => useContext(DirtyContext);
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const content = useRouteMotion<HTMLElement>(pathname);
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const dirtyContext = useMemo(() => ({ dirty, setDirty }), [dirty]);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");
  const [selection, mode] = useState<number | null>(null),
    [day, sun] = useState(false),
    [q, query] = useState("");
  const theme = selection ?? 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const isLogin = pathname === "/admin/login";
  useEffect(() => {
    function sync() {
      const h = new Date().getHours();
      sun(h >= 7 && h < 18);
      try {
        const t = Number(localStorage.getItem("actify-studio-theme") ?? "1");
        mode([0, 1, 2].includes(t) ? t : 1);
      } catch {
        mode((current) => current ?? 1);
      }
    }
    function palette(e: KeyboardEvent) {
      if (
        !e.defaultPrevented &&
        !isLogin &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        query("");
        dialog.current?.showModal();
      }
    }
    const id = requestAnimationFrame(sync),
      interval = setInterval(sync, 60000);
    window.addEventListener("keydown", palette);
    return () => {
      cancelAnimationFrame(id);
      clearInterval(interval);
      window.removeEventListener("keydown", palette);
    };
  }, [isLogin]);
  useEffect(() => {
    if (isLogin) return;
    let sequence = 0;
    const refresh = () => {
      const id = ++sequence;
      void adminApi<{ pending: number }>("session")
        .then((value) => {
          if (id === sequence) setPending(value.pending);
        })
        .catch(() => {});
    };
    if (window.location.pathname !== "/admin") refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    window.addEventListener("actify-feedback", refresh);
    return () => {
      ++sequence;
      clearInterval(timer);
      window.removeEventListener("actify-feedback", refresh);
    };
  }, [isLogin]);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        anchor &&
        anchor.target !== "_blank" &&
        anchor.href !== location.href &&
        !window.confirm("还有未保存的修改，确定离开吗？")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  async function signOut() {
    if (dirty && !window.confirm("还有未保存的修改，确定退出吗？")) return;
    try {
      await adminApi("logout", { method: "POST" });
      setDirty(false);
      router.push("/admin/login");
      router.refresh();
    } catch (error) {
      setError(message(error));
    }
  }
  return (
    <DirtyContext.Provider value={dirtyContext}>
      <div
        data-theme={
          selection === null ? undefined : theme === 1 || (theme === 2 && day) ? "light" : "dark"
        }
        className={
          "cabin-studio " + (isLogin ? "studio-login" : "studio-layout")
        }
      >
        {isLogin ? <Scenery /> : <Published />}
        <header className="studio-nav">
          <Link href="/admin" className="studio-brand">
            <IconTile i={0} />
            Actify <em>Studio</em>
          </Link>
          {!isLogin && (
            <nav aria-label="后台导航">
              {pages.map(([k, n, Icon, i]) => (
                <div key={k}>
                  {(!k || k === "home") && (
                    <small>{!k ? "工作空间" : "站点管理"}</small>
                  )}
                  <Link
                    href={"/admin" + (k ? "/" + k : "")}
                    aria-current={
                      (
                        k
                          ? pathname.startsWith("/admin/" + k)
                          : pathname === "/admin"
                      )
                        ? "page"
                        : undefined
                    }
                  >
                    {i >= 0 ? <IconTile i={i} /> : <Icon size={18} />} {n}
                    {k === "feedback" && pending > 0 && <b>{pending}</b>}
                    <NavSignal />
                  </Link>
                </div>
              ))}
            </nav>
          )}
          {!isLogin && (
            <div className="studio-person">
              <button
                className="studio-k"
                onClick={() => {
                  query("");
                  dialog.current?.showModal();
                }}
              >
                <Command size={15} />
                快捷命令 <kbd>Ctrl K</kbd>
              </button>
              <div>
                <Pixel kind={pathname.startsWith("/admin/posts/") ? 8 : 4} />
                <span>
                  Actify <small>湖畔工作室</small>
                </span>
              </div>
            </div>
          )}
          <div className="studio-tools">
            <a href="/" target="_blank" rel="noreferrer">
              查看网站 <ArrowUpRight size={14} />
            </a>
            <button
              className="theme-toggle"
              title={"主题 · " + themes[theme]}
              aria-label={"切换主题 · " + themes[theme]}
              onClick={() => {
                const value = (theme + 1) % 3;
                swapLayout("theme", () => mode(value));
                try {
                  localStorage.setItem("actify-studio-theme", String(value));
                } catch {}
              }}
            >
              {theme === 0 ? (
                <Moon size={15} />
              ) : theme === 1 ? (
                <Sun size={15} />
              ) : (
                <Clock size={15} />
              )}{" "}
              {themes[theme]}
            </button>
            {!isLogin && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="退出登录"
                onClick={signOut}
              >
                <LogOut size={16} />
              </Button>
            )}
          </div>
        </header>
        {!isLogin && (
          <dialog
            ref={dialog}
            aria-label="快捷命令"
            className="studio-command"
            onClick={(e) => {
              if (e.target === dialog.current) dialog.current.close();
            }}
          >
            <div>
              <div className="flex gap-3">
                <input
                  aria-label="搜索命令"
                  className="admin-input"
                  placeholder="去哪里？"
                  autoFocus
                  value={q}
                  onChange={(e) => query(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      dialog.current?.querySelector("a")?.click();
                    }
                  }}
                />
                <button onClick={() => dialog.current?.close()}>Esc</button>
              </div>
              {pages
                .filter(([k, n]) =>
                  (n + k).toLowerCase().includes(q.toLowerCase()),
                )
                .map(([k, n, Icon]) => (
                  <Link
                    key={k}
                    href={"/admin" + (k ? "/" + k : "")}
                    onClick={() => dialog.current?.close()}
                  >
                    <Icon size={16} />
                    {n}
                  </Link>
                ))}
              {!dirty && (
                <div
                  className="studio-actions"
                  onClick={() => dialog.current?.close()}
                >
                  <NewPost />
                  <NewPost type="notes" />
                  <NewPost type="projects" />
                </div>
              )}
            </div>
          </dialog>
        )}
        <div className="min-w-0">
          {error && (
            <p
              role="alert"
              className="mx-auto max-w-[960px] px-5 pt-4 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <main id="main-content" ref={content} className="min-w-0">
            <PendingContext.Provider value={setPending}>
              {children}
            </PendingContext.Provider>
          </main>
        </div>
      </div>
    </DirtyContext.Provider>
  );
}
