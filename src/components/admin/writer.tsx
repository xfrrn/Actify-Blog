"use client";
import type { Translation } from "@/lib/cms-types";
export const snippets: Record<string, string> = {
  项目复盘: "## 起因\n\n## 实现与取舍\n\n## 结果与数据\n\n## 下次改进\n",
  "SEO 实验":
    "## 假设\n\n## 页面与基线\n\n## 改动\n\n## 对照与观察\n\n## 结论\n",
  表格: "| 项目 | 数值 |\n| --- | --- |\n| 示例 | 1 |\n",
  公式: "$$\nE=mc^2\n$$\n",
  流程图: "```mermaid\nflowchart LR\n  A[草稿] --> B[发布]\n```\n",
  脚注: "[^1]\n\n[^1]: 补充说明\n",
  任务清单: "- [ ] 待办\n",
  引用: "> 引用内容\n",
};
export function Writer({
  post,
  update,
}: {
  post: Translation;
  update: (v: Partial<Translation>) => void;
}) {
  return (
    <details>
      <summary className="cursor-pointer">SEO、系列、作品与分发</summary>
      <div className="grid gap-4 my-4">
        {(
          [
            "seoTitle",
            "shareImage",
            "series",
            "seriesIntro",
            "project",
          ] as const
        ).map((k, i) => (
          <label key={k} className="admin-field">
            {
              [
                "SEO 标题",
                "分享图片地址",
                "系列名称",
                "系列介绍",
                "关联作品地址标识（slug）",
              ][i]
            }
            <input
              className="admin-input"
              value={post[k] || ""}
              onChange={(e) => update({ [k]: e.target.value })}
            />
          </label>
        ))}
        <label>
          章节顺序
          <input
            type="number"
            min={0}
            max={9999}
            className="admin-input"
            value={post.chapter ?? 0}
            onChange={(e) => update({ chapter: Number(e.target.value) })}
          />
        </label>
        {(["note", "hideFromBlog", "hideFromFeed"] as const).map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={!!post[k]}
              onChange={(e) => update({ [k]: e.target.checked })}
            />{" "}
            {["短记", "隐藏于长文列表", "从 RSS 隐藏"][i]}
          </label>
        ))}
      </div>
    </details>
  );
}
