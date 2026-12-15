import { begin, decode, encode, fileLimit, slot, storySlot, type Save } from "@/lib/world/open/save";
import { parseProgress } from "@/lib/world/progress";
import { type Basin } from "@/lib/world/open/geography";
import { climate, type T } from "@/lib/world/open/climate";
import { panel, type Panel } from "./visits";

export function pocket(b: Basin, t: T, warning: (s: string) => void) {
  let backup: string | null = null,
    classic: string | null = null,
    allowed = true;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  let s = begin(b, seed, Date.now());
  // Only the first entrance opens inside the cabin. Existing saves stay put.
  s.room = true;
  s.at = { x: 0, y: 38 };
  try {
    backup = localStorage.getItem(slot);
    classic = localStorage.getItem(storySlot);
    if (backup) s = decode(JSON.parse(backup));
    if (classic) s.story = parseProgress(JSON.parse(classic));
  } catch {
    allowed = false;
    warning(
      t(
        "存档无法读取，原文件已保留。当前仅临时游玩。",
        "Save unavailable. Playing temporarily, original untouched.",
      ),
    );
  }
  function commit(s: Save) {
    if (!allowed) return false;
    try {
      if (backup !== localStorage.getItem(slot) || classic !== localStorage.getItem(storySlot)) {
        allowed = false;
        warning(
          t(
            "另一页已更新进度。本页停止写入，请刷新或导出。",
            "Progress changed elsewhere. Reload or export.",
          ),
        );
        return false;
      }
      s.stamp = Date.now();
      const next = encode(s),
        book = JSON.stringify(s.story);
      localStorage.setItem(slot, next);
      backup = next;
      if (book !== classic) {
        localStorage.setItem(storySlot, book);
        classic = book;
      }
      if (s.story.book?.festival || s.mail.pages.dawn) localStorage.setItem("lake-badge:ferryman", "1");
      return true;
    } catch {
      allowed = false;
      warning(t("无法自动保存，离开前请导出。", "Autosave failed. Export before leaving."));
      return false;
    }
  }
  return { s, commit };
}
function file(s: Save) {
  const url = URL.createObjectURL(new Blob([encode(s)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "starfall-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const endpoint = "/api/reader/voyage";
function details(s: Save, t: T) {
  return (
    t("第 ", "Day ") +
    climate(s).day +
    t(" 天 · ", " · ") +
    s.seen.length +
    t(" 岛 · ", " islands · ") +
    s.books.length +
    t(" 份手稿", " pages") +
    t(" · 夜邮 ", " · Night Post ") +
    Object.keys(s.mail.pages).length
  );
}
export function files(
  s: Save,
  t: T,
  show: (v: Panel) => void,
  replace: (s: Save) => boolean,
  signal: AbortSignal,
): Panel {
  const bad = () =>
    show(
      panel(
        t("读取失败", "Load failed"),
        t(
          "存档格式不正确或服务不可用。原进度已保留。",
          "Invalid file or service unavailable. Existing progress kept.",
        ),
      ),
    );
  function restore(raw: unknown) {
    const next = decode(raw);
    show(
      panel(
        t("替换本机进度？", "Replace local journey?"),
        details(next, t) +
          "\n" +
          t("将同时替换来信进度。建议先导出备份。", "Includes letters. Export your current journey first."),
        [
          {
            label: t("先导出当前进度", "Export current journey"),
            do() {
              file(s);
              return files(s, t, show, replace, signal);
            },
          },
          {
            label: t("确认读取", "Confirm load"),
            do() {
              if (!replace(next)) return panel(t("无法覆盖，先刷新页面", "Reload before replacing"));
            },
          },
        ],
      ),
    );
  }
  function importFile() {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".json,application/json";
    picker.onchange = async () => {
      const f = picker.files?.[0];
      if (!f || signal.aborted) return;
      try {
        if (f.size > fileLimit) throw Error("Too large");
        const raw = JSON.parse(await f.text());
        if (!signal.aborted) restore(raw);
      } catch {
        if (!signal.aborted) bad();
      }
    };
    picker.click();
  }
  async function cloud() {
    try {
      const r = await fetch(endpoint, { signal, cache: "no-store" });
      if (r.status === 401) {
        show(
          panel(
            t("需要登录读者书架", "Sign in to your bookshelf"),
            t(
              "也可以直接导出存档，在另一台设备上导入。",
              "You can also export and import without an account.",
            ),
            [{ label: t("前往书架", "Open bookshelf"), href: "/reader" }],
          ),
        );
        return;
      }
      if (!r.ok) throw Error();
      const { revision, profile, updated_at } = await r.json();
      const local = details(s, t);
      const remote = profile
        ? details(decode(profile), t) + "\n" + new Date(updated_at).toLocaleString()
        : t("暂无", "Empty");
      async function upload() {
        try {
          const result = await fetch(endpoint, {
            signal,
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ revision, profile: s }),
          });
          if (result.status === 409)
            return show(
              panel(
                t("云端已被更新", "Newer cloud save"),
                t("本次未覆盖。请重新核对两份进度。", "No overwrite. Compare both saves again."),
              ),
            );
          if (!result.ok) throw Error();
          show(panel(t("已同步到书架", "Uploaded"), details(s, t)));
        } catch {
          if (!signal.aborted) bad();
        }
      }
      show(
        panel(
          t("云存档", "Cloud save"),
          t("本机 · ", "Device · ") + local + "\n" + t("云端 · ", "Cloud · ") + remote,
          [
            {
              label: profile
                ? t("用本机覆盖云端", "Replace cloud with local")
                : t("上传本机进度", "Upload local journey"),
              do() {
                if (profile)
                  return panel(t("确认覆盖云端进度？", "Overwrite cloud save?"), remote, [
                    {
                      label: t("确认上传", "Confirm upload"),
                      do() {
                        void upload();
                        return panel(t("正在同步…", "Syncing…"));
                      },
                    },
                  ]);
                void upload();
                return panel(t("正在同步…", "Syncing…"));
              },
            },
            {
              label: t("读取云端进度", "Load cloud save"),
              disabled: !profile,
              do() {
                queueMicrotask(() => {
                  if (!signal.aborted) restore(profile);
                });
                return panel(t("正在读取…", "Loading…"));
              },
            },
          ],
        ),
      );
    } catch {
      if (!signal.aborted) bad();
    }
  }
  return {
    ...panel(
      t("存档", "Save"),
      details(s, t) +
        "\n" +
        t(
          "在此浏览器自动保存。云端只在你选择上传时写入。",
          "Autosaved in this browser. Upload only when you choose.",
        ),
      [
        {
          label: t("导出存档", "Export"),
          do() {
            file(s);
            return files(s, t, show, replace, signal);
          },
        },
        {
          label: t("从文件导入", "Import"),
          do() {
            importFile();
            return files(s, t, show, replace, signal);
          },
        },
        {
          label: t("查看云存档", "Check cloud save"),
          do() {
            void cloud();
            return panel(t("正在读取…", "Loading…"));
          },
        },
      ],
    ),
    kind: "save",
  };
}
