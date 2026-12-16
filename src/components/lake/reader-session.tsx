"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { notifyReader, watchReader, type MailStep } from "./email-signin";

type Profile = {
  id: number;
  email: string;
  locale: string;
  topic: string;
  subscribed: boolean;
  studio: boolean;
  saved: string[];
};
type Account = { enabled: boolean; profile: Profile | null };
type Session = {
  current?: Account;
  mail?: MailStep;
  remember: (step?: MailStep) => void;
  pending: boolean;
  failed: boolean;
  preview: boolean;
  sync: () => void;
  open: (panel: "reader" | "saved") => void;
};
const ReaderContext = createContext<Session | null>(null);
export function useReader() {
  const session = useContext(ReaderContext);
  if (!session) throw Error("Reader session unavailable");
  return session;
}

export async function readerAction(data: object) {
  const res = await fetch("/api/reader", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401) notifyReader();
  if (!res.ok) throw Error("Failed");
  notifyReader();
}

// The layout only passes a cookie-presence hint. Never serialize credentials or
// persist reader details in local storage. Anonymous visits need no profile GET.
export function ReaderProvider({
  required,
  preview,
  children,
  open,
}: {
  required: boolean;
  preview: boolean;
  children: ReactNode;
  open: Session["open"];
}) {
  const [current, setCurrent] = useState<Account>();
  // Keep only the address and timestamp while the dialog is closed on this
  // tab. The six digits never leave the mounted form except for verification.
  const [mail, remember] = useState<MailStep>();
  useEffect(() => {
    if (!mail) return;
    const timer = setTimeout(() => remember(undefined), mail.sentAt + 600000 - Date.now());
    return () => clearTimeout(timer);
  }, [mail]);
  const [failed, fail] = useState(false);
  const request = useRef<AbortController | null>(null);
  const sync = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch("/api/reader", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw Error("Unavailable");
      const result: Account = await response.json();
      if (request.current === controller) {
        if (result.profile) remember(undefined);
        setCurrent(result);
        fail(false);
      }
    } catch {
      if (request.current === controller) {
        setCurrent(undefined);
        fail(true);
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }, []);
  useEffect(() => {
    if (preview) return;
    const stop = watchReader(sync);
    window.addEventListener("reader-change", sync);
    return () => {
      stop();
      window.removeEventListener("reader-change", sync);
      request.current?.abort();
      request.current = null;
    };
  }, [preview, sync]);
  useEffect(() => {
    if (required && !preview && !current && !failed && !request.current) void sync();
  }, [current, failed, preview, required, sync]);

  const pending = required && !current && !failed;
  const value = useMemo(
    () => ({ current, mail, remember, pending, failed, preview, sync, open }),
    [current, mail, pending, failed, preview, sync, open],
  );
  return <ReaderContext.Provider value={value}>{children}</ReaderContext.Provider>;
}
