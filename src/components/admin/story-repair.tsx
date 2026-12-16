import { Button } from "@/components/ui/button";
import { marks } from "@/lib/lake-ai/blueprint";
import { maxCorrections, type Desk } from "@/lib/lake-ai/contract";

type Job = Desk["jobs"][number];

export function StorySteps({ job }: { job: Job }) {
  const { repair, status, requests } = job;
  const correcting = !!repair?.faults.length && (status === "queued" || status === "working");
  const nextRound = (repair?.round ?? 0) + Number(status === "queued");
  const validated = !!job.result;
  const rejected = status === "rejected";
  const legacyValidation = !repair && job.message.includes("未通过校验");
  const step = validated
    ? status === "live"
      ? 4
      : 3
    : legacyValidation || (repair?.faults.length && status !== "working")
      ? 2
      : repair || status === "working" || (requests && status === "failed")
        ? 1
        : 0;
  const labels = ["提取原文", correcting ? "修正剧情" : "编写剧情", "校验剧情", "审核", "入湖"];
  return (
    <div className="story-steps" aria-live="polite">
      <ol aria-label="生成进度">
        {labels.map((label, i) => {
          const done = i < step || status === "live";
          const blocked = i === step && (status === "failed" || rejected || status === "budget");
          return (
            <li
              key={i}
              aria-current={i === step ? "step" : undefined}
              data-tone={done ? "done" : blocked ? "blocked" : i === step ? "active" : "later"}
            >
              <span>{done ? "✓" : blocked ? "!" : i + 1}</span>
              {label}
            </li>
          );
        })}
      </ol>
      <small>
        {requests > 0 && "累计请求 " + requests + " 次　"}
        {correcting &&
          "自动纠错 " +
            (nextRound - 1) +
            " / " +
            maxCorrections +
            (status === "working" ? " · 处理中" : " · 排队中")}
        {status === "working" && !correcting && "正在等待模型返回"}
        {status === "failed" && !repair && !requests && "任务已停止"}
        {status === "failed" && !repair && !!requests && "旧记录未保留可编辑草稿"}
        {status === "failed" && repair && !repair.draft && "没有可安全保留的剧情字段"}
        {status === "review" && "校验通过，审核后才会出现在游戏里"}
      </small>
      {!!repair?.faults.length && (
        <ul className="tale-error">
          {repair.faults.map((fault) => (
            <li key={fault}>{fault}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
const fields = {
  title: "奇遇名称",
  npc: "居民姓名",
  item: "道具名",
  request: "居民请求",
  ending: "结局",
  thread: "后续线索",
};
export function StoryRepair({
  job,
  ports,
  materials,
  busy,
  error,
  cancel,
  save,
}: {
  job: Job;
  ports: Record<string, string>;
  materials: Record<string, string>;
  busy: boolean;
  error: string;
  cancel: () => void;
  save: (draft: object) => void;
}) {
  const repair = job.repair;
  const draft = repair?.draft;
  if (!draft || !repair) return null;
  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const lines = (lang: string) =>
      Object.fromEntries(Object.keys(fields).map((key) => [key, data.get(lang + "." + key)]));
    save({
      detail: data.get("detail"),
      previous: data.get("previous") || null,
      mark: data.get("mark"),
      tool: data.get("tool"),
      destination: data.get("destination"),
      material: data.get("material"),
      zh: lines("zh"),
      en: lines("en"),
    });
  }
  const options = {
    destination: ["制作地点", Object.entries(ports).filter(([key]) => key !== job.zone)],
    tool: [
      "工具",
      [
        ["lens", "透镜"],
        ["compass", "罗盘"],
        ["lantern", "提灯"],
      ],
    ],
    material: ["材料", Object.entries(materials)],
    mark: ["图案", Object.entries(marks).map(([key, names]) => [key, names[0]])],
    previous: ["前篇", repair.previous.map(({ ref, subject }) => [ref, subject])],
  } as const;
  return (
    <form
      className="tale-preview"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <fieldset className="story-repair" disabled={busy}>
        <legend>修订失败稿</legend>
        <small>保留了可安全读取的字段。请补全空白项，校验通过后仍需人工审核，不调用模型。</small>
        <label>
          原文细节
          <input
            className="admin-input"
            name="detail"
            required
            defaultValue={draft.detail}
            placeholder="照抄原文连续 2 至 8 个字"
          />
        </label>
        {Object.entries(options).map(([name, [label, choices]]) => {
          const value = draft[name as keyof typeof options];
          return (
            <label key={name}>
              {label}
              <select
                className="admin-input"
                name={name}
                required={name !== "previous"}
                defaultValue={choices.some(([key]) => key === value) ? (value ?? "") : ""}
              >
                <option value="">{name === "previous" ? "独立故事" : "请选择"}</option>
                {choices.map(([key, text]) => (
                  <option value={key} key={key}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {(["zh", "en"] as const).map((lang) => (
          <div key={lang} className="story-language">
            <strong>{lang === "zh" ? "中文" : "English"}</strong>
            {Object.entries(fields).map(([key, label]) => (
              <label key={key}>
                {label}
                <textarea
                  className="admin-input"
                  name={lang + "." + key}
                  required
                  rows={["request", "ending"].includes(key) ? 4 : 2}
                  defaultValue={draft[lang][key as keyof typeof fields]}
                />
              </label>
            ))}
          </div>
        ))}
        {error && (
          <p role="alert" className="tale-error">
            {error}
          </p>
        )}
        <div className="lake-row">
          <Button type="submit">校验并送审</Button>
          <Button type="button" variant="outline" onClick={cancel}>
            取消修订
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
