"use client";
import { useEffect, useState } from "react";
import { ListFilter, ShieldCheck, ChartNoAxesColumn } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BottleDesk, BottleRules, BottleCheck } from "@/lib/drift/contract";
import { adminApi, jsonBody, message } from "./api";
import { useUnsavedChanges } from "./shell";

const api = "lake/bottle-rules";
export function BottlePolicy({
  desk,
  loading,
  saved,
}: {
  desk: BottleDesk;
  loading: boolean;
  saved: (rules: BottleRules) => void;
}) {
  const [draft, edit] = useState<{ value: string; version: number }>(),
    [sample, write] = useState("");
  const [feedback, say] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const original = desk.terms.join("\n");
  const value = draft?.value ?? original,
    dirty = value !== original;
  const stale = dirty && draft?.version !== desk.version;
  const terms = value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const { setDirty } = useUnsavedChanges();
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  function change(v: string) {
    edit(v === original ? undefined : { value: v, version: dirty ? draft!.version : desk.version });
    say("");
    warn("");
  }
  async function act(test: boolean) {
    wait(true);
    warn("");
    say("");
    try {
      if (test) {
        const result = await adminApi<BottleCheck>(api, jsonBody({ terms, text: sample }, "POST"));
        say(
          result.pass
            ? "试测通过，未投递。"
            : result.reason === "contact"
              ? "将拦截 · 含网址或联系方式。"
              : "将拦截 · 命中「" + result.term + "」",
        );
      } else {
        if (stale) return;
        const updated = await adminApi<BottleRules>(
          api,
          jsonBody({ version: draft?.version ?? desk.version, terms }),
        );
        saved(updated);
        edit(undefined);
        say("已保存，新提交的原信和回信将使用第 " + updated.version + " 版。");
      }
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <aside className="bottle-sidebar">
      <section className="sheet" id="bottle-terms">
        <h2>
          <ShieldCheck size={18} />
          关键词机审{" "}
          <small>
            第 {desk.version} 版{dirty ? " · 未保存" : ""}
          </small>
        </h2>
        <fieldset disabled={loading || busy} className="grid min-w-0 gap-3">
          <label>
            拦截词 · 每行一个
            <textarea
              className="admin-input mt-2"
              aria-label="拦截关键词"
              spellCheck={false}
              value={value}
              onChange={(e) => change(e.target.value)}
              rows={6}
            />
          </label>
          <small>
            可编辑内置词，共 {terms.length} / 300
            条。忽略大小写、全半角、空格和标点。网址及联系方式另行检查。
          </small>
          {stale && (
            <div role="alert" className="text-destructive">
              其他窗口已更新词库。请先复制你新增的词，放弃修改后再合并。
              <details>
                <summary>对照最新词库</summary>
                <p className="whitespace-pre-wrap">{original}</p>
              </details>
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={() => void act(false)}
              disabled={!dirty || stale || !terms.length || terms.length > 300}
            >
              保存词库
            </Button>
            <Button
              variant="outline"
              onClick={() => change([...new Set([...terms, ...desk.defaults])].join("\n"))}
            >
              补回内置词
            </Button>
            {dirty && (
              <button type="button" onClick={() => change(original)}>
                放弃修改
              </button>
            )}
          </div>
          <label className="border-t pt-3">
            <span className="flex items-center gap-2">
              <ListFilter size={16} />
              试测当前词库
            </span>
            <textarea
              className="admin-input mt-2"
              aria-label="试测内容"
              placeholder="输入一段样例，保存前也可以检查"
              value={sample}
              onChange={(e) => {
                write(e.target.value);
                warn("");
                say("");
              }}
              rows={2}
              maxLength={360}
            />
          </label>
          <Button variant="outline" disabled={!sample.trim()} onClick={() => void act(true)}>
            检查样例
          </Button>
          {feedback && (
            <p role="status" className="text-[var(--ink)]">
              {feedback}
            </p>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </fieldset>
      </section>
      <section className="sheet" id="bottle-hits">
        <h2>
          <ChartNoAxesColumn size={18} />近 7 天拦截 <small>前 20 项</small>
        </h2>
        <small>仅统计命中规则和次数，不保留拦截原文。</small>
        {desk.stats.hits.length ? (
          <table>
            <thead>
              <tr>
                <th>命中规则</th>
                <th>原信</th>
                <th>回信</th>
              </tr>
            </thead>
            <tbody>
              {desk.stats.hits.map((h) => (
                <tr key={h.reason + "-" + h.term}>
                  <td>{h.term || "网址或联系方式"}</td>
                  <td>{h.casts}</td>
                  <td>{h.replies}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-muted-foreground mt-4">暂无拦截记录。</p>
        )}
      </section>
    </aside>
  );
}
