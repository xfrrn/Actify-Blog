"use client";
/* eslint-disable @next/next/no-img-element */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from "react";
import { Upload, ImagePlus, Check, Copy, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Media } from "@/lib/cms-types";
import { adminApi, jsonBody, message } from "./api";
import { Pagination } from "./content-list";
import { afterDialogClose, usePaneMotion } from "@/components/layout/motion";

function imageType(file: File) {
  if (file.type === "image/jpg") return "image/jpeg";
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const ext = file.name.match(/\.(png|jpe?g|gif|webp)$/i)?.[1].toLowerCase();
  return ext ? "image/" + (ext === "jpg" ? "jpeg" : ext) : "";
}

export function imageFiles(data: DataTransfer) {
  const images = (files: File[]) =>
    files.filter((file) => imageType(file).startsWith("image/"));
  const files = images(Array.from(data.files));
  // Some clipboard providers expose only items. Do not upload the same image twice.
  return files.length
    ? files
    : images(
        Array.from(data.items ?? []).flatMap((item) => {
          const file = item.kind === "file" && item.getAsFile();
          return file ? [file] : [];
        }),
      );
}

export async function uploadFile(file: File) {
  if (!file.size) throw new Error("图片为空，请重新复制。");
  if (file.size > 10 * 1024 * 1024) throw new Error("图片不能超过 10MB。");
  const type = imageType(file);
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type))
    throw new Error("请选择 JPEG、PNG、WebP 或 GIF 图片。");
  const body = new FormData();
  body.append(
    "file",
    type === file.type ? file : new File([file], file.name, { type }),
  );
  const media = await adminApi<Media>("media", { method: "POST", body });
  if (!media?.url) throw new Error("未收到图片地址，请先检查素材库。");
  return media;
}
export function MediaLibrary({
  onSelect,
}: {
  onSelect?: (media: Media) => void;
}) {
  const [folder, selectFolder] = useState(""),
    [folders, collect] = useState<string[]>([]);
  const [query, find] = useState(""),
    [unused, filter] = useState(false);
  const [items, setItems] = useState<Media[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState("");
  const [pending, setPending] = useState<Media | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const gallery = usePaneMotion<HTMLDivElement>(items);
  useEffect(() => {
    if (pending) confirmation.current?.showModal();
  }, [pending]);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const previousQuery = useRef(query);
  const cancelLoad = useCallback(() => {
    request.current?.abort();
  }, []);
  const load = useCallback(async () => {
    cancelLoad();
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await adminApi<{
        items: Media[];
        total: number;
        folders: string[];
      }>(
        `media?page=${page}&q=${encodeURIComponent(query)}&unused=${unused}&folder=${encodeURIComponent(folder)}`,
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) {
        if (folder && !result.folders.includes(folder)) {
          selectFolder("");
          setPage(1);
        } else if (!result.items.length && page > 1) {
          setPage(Math.max(1, Math.ceil(result.total / 24)));
        }
        setItems(result.items);
        collect(result.folders);
        setTotal(result.total);
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
    }
  }, [page, query, unused, folder, cancelLoad]);
  useEffect(() => {
    const typing = query && previousQuery.current !== query;
    previousQuery.current = query;
    const timer = setTimeout(load, typing ? 180 : 0);
    return () => {
      clearTimeout(timer);
      cancelLoad();
    };
  }, [load, cancelLoad, query]);
  async function remove() {
    if (!pending || pending.uses !== 0 || deleting || busy || onSelect) return;
    setDeleting(true);
    cancelLoad();
    setError("");
    setNotice("");
    try {
      await adminApi("media/" + encodeURIComponent(pending.id), {
        method: "DELETE",
      });
      setItems((current) => current.filter((item) => item.id !== pending.id));
      setNotice(
        "已删除「" +
          pending.name +
          "」和对应的" +
          (pending.storage === "r2" ? " R2 原图。" : "本地原图。"),
      );
    } catch (error) {
      setError(message(error));
    } finally {
      confirmation.current?.close();
      setPending(null);
      setDeleting(false);
      await load();
    }
  }
  async function upload(files: File[]) {
    if (!files.length || busy || pending) return;
    setNotice("");
    setBusy(true);
    setError("");
    try {
      for (const file of files) {
        const m = await uploadFile(file);
        if (folder)
          await adminApi(
            "media/" + m.id + "?move=1",
            jsonBody({ folder, previous: m.name }),
          );
      }
      if (page === 1) await load();
      else setPage(1);
    } catch (error) {
      setError(message(error));
      await load();
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  function paste(event: ClipboardEvent) {
    const files = imageFiles(event.clipboardData);
    if (files.length) {
      event.preventDefault();
      void upload(files);
    }
  }
  function drop(event: DragEvent) {
    event.preventDefault();
    void upload([...event.dataTransfer.files]);
  }
  async function copy(item: Media) {
    try {
      await navigator.clipboard.writeText(
        new URL(item.url, location.origin).href,
      );
      setCopied(item.id);
    } catch {
      setError("复制失败，请打开图片后复制地址。");
    }
  }
  return (
    <section
      onPaste={paste}
      onDragOver={(event) => event.preventDefault()}
      onDrop={drop}
      aria-label="图片素材库"
    >
      <div
        className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-muted/20 px-6 py-8 text-center"
        tabIndex={0}
      >
        <ImagePlus className="size-6 text-muted-foreground" />
        <p className="text-sm">拖入图片，或在这里粘贴截图</p>
        <p className="text-xs text-muted-foreground">
          JPEG、PNG、WebP、GIF · 每张最大 10MB · 上传后拥有公开链接
        </p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          aria-label="选择图片文件"
          onChange={(event) => void upload([...(event.target.files || [])])}
        />
        <Button
          variant="outline"
          disabled={busy}
          className="gap-2"
          onClick={() => input.current?.click()}
        >
          <Upload className="size-4" />
          {busy ? "正在上传…" : "选择图片"}
        </Button>
      </div>
      {notice && (
        <p role="status" className="mt-4 break-all text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}{" "}
          {error.includes("登录") && (
            <a
              href="/admin/login"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              重新登录
            </a>
          )}
        </p>
      )}
      <div className="my-3 flex flex-wrap items-center gap-4">
        <select
          aria-label="素材文件夹"
          className="admin-input max-w-48"
          value={folder}
          onChange={(e) => {
            selectFolder(e.target.value);
            setPage(1);
          }}
        >
          <option value="">全部文件夹</option>
          {[...new Set([...folders, ...(folder ? [folder] : [])])].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <input
          type="search"
          className="admin-input max-w-60"
          placeholder="按名称或说明查找"
          value={query}
          onChange={(e) => {
            find(e.target.value);
            setPage(1);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={unused}
            onChange={(e) => {
              filter(e.target.checked);
              setPage(1);
            }}
          />{" "}
          未引用
        </label>
      </div>
      <div className="mt-6 media-masonry" ref={gallery}>
        {items.map((item) => (
          <div
            key={item.id}
            className="min-w-0 overflow-hidden rounded-xl border"
          >
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              aria-label={`查看 ${item.name}`}
              className="block bg-muted/40"
            >
              <img
                src={item.url}
                alt={item.alt || item.name}
                loading="lazy"
                decoding="async"
                width={item.width}
                height={item.height}
                className="w-full h-auto max-h-80 object-contain"
              />
            </a>
            <div className="space-y-2 p-3">
              <p className="truncate text-xs font-medium" title={item.name}>
                {item.name}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {item.width} × {item.height} · {Math.ceil(item.size / 1024)} KB
                · {item.storage === "r2" ? "R2" : "本地"}
              </p>
              <p className="text-xs text-muted-foreground">
                {item.uses === 0
                  ? "未引用"
                  : "引用 " + item.uses + " · " + item.sources?.join("、")}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-1.5 text-xs"
                  onClick={() => copy(item)}
                >
                  {copied === item.id ? (
                    <Check className="size-3" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                  {copied === item.id ? "已复制" : "链接"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="px-2"
                  onClick={async () => {
                    const alt = prompt(
                      "替代文字 · 用于下次插图，不修改已有文章",
                      item.alt || "",
                    );
                    if (alt === null) return;
                    try {
                      await adminApi(
                        "media/" + item.id,
                        jsonBody({ alt, previous: item.alt || "" }),
                      );
                      await load();
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  说明
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const name = prompt(
                      "移动到文件夹 · 输入新名称可创建，留空移回根目录",
                      item.name.includes("/") ? item.name.split("/")[0] : "",
                    );
                    if (name === null) return;
                    try {
                      await adminApi(
                        "media/" + item.id + "?move=1",
                        jsonBody({ folder: name, previous: item.name }),
                      );
                      setError("");
                      await load();
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  移动
                </Button>
                {!onSelect && item.uses === 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto gap-1 px-1.5 text-destructive hover:text-destructive"
                    aria-label={"删除 " + item.name}
                    disabled={busy || deleting}
                    onClick={() => setPending(item)}
                  >
                    <Trash2 className="size-3.5" />
                    删除
                  </Button>
                )}
                {onSelect && (
                  <Button
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => onSelect(item)}
                  >
                    选择
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {!items.length && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {query || unused
            ? "未找到匹配的素材。"
            : "上传第一张图片，用在文章或作品中。"}
        </p>
      )}
      <Pagination page={page} total={total} pageSize={24} onChange={setPage} />
      {pending && (
        <dialog
          ref={confirmation}
          aria-labelledby="delete-media-title"
          aria-describedby="delete-media-warning"
          onCancel={(e) => {
            if (deleting) e.preventDefault();
          }}
          onClose={(e) =>
            afterDialogClose(e.currentTarget, () => setPending(null))
          }
          className="w-[min(420px,92vw)] rounded-xl p-6 shadow-xl"
        >
          <h2 id="delete-media-title" className="text-lg font-semibold">
            永久删除这张图片？
          </h2>
          <div className="my-5 flex items-center gap-3 rounded-lg border bg-muted/20 p-3">
            <img
              src={pending.url}
              alt=""
              className="size-16 shrink-0 rounded object-contain"
            />
            <div className="min-w-0 text-sm">
              <p className="break-all font-medium">{pending.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {pending.width} × {pending.height} ·{" "}
                {Math.ceil(pending.size / 1024)} KB · 未引用
              </p>
            </div>
          </div>
          <div
            id="delete-media-warning"
            className="space-y-2 text-sm leading-relaxed"
          >
            <p>
              将同时删除素材记录和
              {pending.storage === "r2"
                ? " Cloudflare R2 中的"
                : "本地磁盘上的"}
              原图，无法撤销。
            </p>
            <p className="text-muted-foreground">
              请确认站外没有使用这张图，其他窗口也没有尚未保存的引用。删除后缓存图片可能短时间内仍可访问。
            </p>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => confirmation.current?.close()}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              className="gap-2 bg-red-700 text-white hover:bg-red-800"
              disabled={deleting}
              onClick={remove}
            >
              <Trash2 className="size-4" />
              {deleting ? "正在删除…" : "永久删除"}
            </Button>
          </div>
        </dialog>
      )}
    </section>
  );
}
export function MediaPicker({
  onSelect,
  onClose,
}: {
  onSelect: (media: Media) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={(e) => afterDialogClose(e.currentTarget, onClose)}
      className="m-auto max-h-[90dvh] w-[min(960px,94vw)] overflow-y-auto rounded-xl border bg-background p-5 text-foreground backdrop:bg-black/40 sm:p-7"
      aria-labelledby="media-picker-title"
    >
      <div className="mb-6 flex items-center justify-between">
        <h2 id="media-picker-title" className="text-lg font-semibold">
          选择图片
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="关闭素材库"
          onClick={() => dialog.current?.close()}
        >
          <X className="size-4" />
        </Button>
      </div>
      <MediaLibrary
        onSelect={(item) => {
          onSelect(item);
          onClose();
        }}
      />
    </dialog>
  );
}
