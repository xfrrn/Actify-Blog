"use client";
import { useState } from "react";
import { adminApi, jsonBody, message } from "./api";
import { useRouter } from "next/navigation";
import type { ContentRecord } from "@/lib/cms-types";
export function NewPost({ note = false }: { note?: boolean }) {
  const router = useRouter(),
    [busy, set] = useState(false),
    [error, say] = useState("");
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          set(true);
          try {
            const e = await adminApi<ContentRecord<"posts">>("posts", {
              method: "POST",
            });
            if (note)
              await adminApi(
                "posts/" + e.id,
                jsonBody({
                  action: "save",
                  version: e.version,
                  slug: "note-" + e.id.slice(0, 8),
                  data: {
                    zh: {
                      ...e.data.zh,
                      category: "短记",
                      note: true,
                      hideFromBlog: true,
                    },
                  },
                }),
              );
            router.push("/admin/posts/" + e.id);
          } catch (e) {
            say(message(e));
            set(false);
          }
        }}
      >
        {note ? "随手记" : "＋ 写文章"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
