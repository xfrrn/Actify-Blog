"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  LogOut,
  LayoutDashboard,
  BookOpen,
  Boxes,
  Images,
  MessagesSquare,
  Settings2,
  Waves,
  Archive,
  FlaskConical,
} from "lucide-react";
import { ModeToggle } from "@/components/layout/mode-toggle";
import { Button } from "@/components/ui/button";
import { adminApi, message } from "./api";

const DirtyContext = createContext({
  dirty: false,
  setDirty: (_value: boolean) => {},
});
export const useUnsavedChanges = () => useContext(DirtyContext);
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");
  const isLogin = pathname === "/admin/login";
  useEffect(() => {
    if (isLogin) return;
    const refresh = () => {
      void adminApi<{ pending: number }>("session")
        .then((value) => setPending(value.pending))
        .catch(() => {});
    };
    refresh();
    window.addEventListener("actify-feedback", refresh);
    return () => window.removeEventListener("actify-feedback", refresh);
  }, [pathname, isLogin]);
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
    <DirtyContext.Provider value={{ dirty, setDirty }}>
      <div className={isLogin ? "studio-login" : "studio-layout"}>
        <header className="studio-nav">
          <Link href="/admin" className="studio-brand">
            <Waves size={30} />
            Actify <em>Studio</em>
          </Link>
          {!isLogin && (
            <nav aria-label="后台导航">
              {(
                [
                  ["", "工作台", LayoutDashboard],
                  ["posts", "文章", BookOpen],
                  ["projects", "作品", Boxes],
                  ["media", "素材", Images],
                  ["feedback", "反馈", MessagesSquare],
                  ["transfer", "导入导出", Archive],
                  ["insights", "实验室", FlaskConical],
                  ["settings", "网站设置", Settings2],
                ] as const
              ).map(([k, n, Icon]) => (
                <Link
                  key={k}
                  href={k ? "/admin/" + k : "/admin"}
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
                  <Icon size={17} />
                  {n}
                  {k === "feedback" && pending > 0 && <b>{pending}</b>}
                </Link>
              ))}
            </nav>
          )}
          <div className="studio-tools">
            <a href="/" target="_blank" rel="noreferrer">
              查看网站 <ArrowUpRight size={14} />
            </a>
            <ModeToggle />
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
        <div className="min-w-0">
          {error && (
            <p
              role="alert"
              className="mx-auto max-w-[960px] px-5 pt-4 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <main id="main-content" className="min-w-0">
            {children}
          </main>
        </div>
      </div>
    </DirtyContext.Provider>
  );
}
