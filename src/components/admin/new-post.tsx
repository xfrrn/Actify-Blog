"use client";
import { useState } from "react";
import { adminApi, message } from "./api";
import { useRouter } from "next/navigation";
import { IconTile } from "./scenery";
import type { ContentRecord } from "@/lib/cms-types";
const actions = {
  posts: ["写文章", "教程、长文和复盘", 1],
  notes: ["写短记", "随手记录想法和近况", 3],
  projects: ["添加作品", "展示工具和项目", 4],
} as const;
export function NewPost({
  type = "posts",
  card = false,
}: {
  type?: keyof typeof actions;
  card?: boolean;
}) {
  const [label, hint, icon] = actions[type];
  const router = useRouter(),
    [busy, set] = useState(false),
    [error, say] = useState("");
  return (
    <>
      <button
        disabled={busy}
        aria-label={label}
        className={card ? "sheet studio-create" : undefined}
        onClick={async () => {
          set(true);
          try {
            const e = await adminApi<ContentRecord>(
              type === "notes" ? "posts?type=note" : type,
              { method: "POST" },
            );
            router.push("/admin/" + type + "/" + e.id);
          } catch (e) {
            say(message(e));
            set(false);
          }
        }}
      >
        {card ? (
          <>
            <IconTile i={icon} />
            <span>
              <strong>{label}</strong>
              <small>{hint}</small>
            </span>
            <span aria-hidden>＋</span>
          </>
        ) : (
          label
        )}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
