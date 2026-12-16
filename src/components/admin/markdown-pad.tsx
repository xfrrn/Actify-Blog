"use client";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Compartment,
  EditorState,
  Transaction,
  Annotation,
} from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import {
  history,
  historyKeymap,
  defaultKeymap,
  undo,
  redo,
} from "@codemirror/commands";
import { search, searchKeymap, openSearchPanel } from "@codemirror/search";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import {
  autocompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  Heading2,
  Heading3,
  Link2,
  Quote,
  CodeXml,
  ImagePlus,
  List,
  ListOrdered,
  Table2,
  Search,
  Blocks,
  SquareCheckBig,
  type LucideIcon,
} from "lucide-react";
import { imageFiles, uploadFile } from "./media-library";
import { message } from "./api";
import { snippets } from "./writer";

const external = Annotation.define<boolean>();
const access = new Compartment();
const editable = (enabled: boolean) => [
  EditorState.readOnly.of(!enabled),
  EditorView.editable.of(enabled),
];
const colors = HighlightStyle.define([
  { tag: tags.heading, color: "var(--ink)", fontWeight: "700" },
  { tag: tags.heading1, fontSize: "1.48em" },
  { tag: tags.heading2, fontSize: "1.28em" },
  { tag: tags.heading3, fontSize: "1.13em" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.url], color: "var(--pad-link)" },
  {
    tag: tags.monospace,
    color: "var(--pad-code)",
    fontFamily: "Consolas,monospace",
  },
  {
    tag: [tags.quote, tags.processingInstruction, tags.meta],
    color: "var(--muted-foreground)",
  },
]);
const phrases = EditorState.phrases.of({
  Find: "查找",
  Replace: "替换为",
  next: "下一个",
  previous: "上一个",
  all: "全选",
  replace: "替换",
  "replace all": "全部替换",
  "match case": "区分大小写",
  "by word": "全词",
  regexp: "正则",
  close: "关闭",
});
function completions(ctx: CompletionContext) {
  const line = ctx.state.doc.lineAt(ctx.pos);
  if (!/^\/[\p{L} ]*$/u.test(line.text) || ctx.pos !== line.to) return null;
  return {
    from: line.from,
    options: Object.entries(snippets).map(([name, apply]) => ({
      label: "/" + name,
      displayLabel: name,
      apply,
      type: "text",
    })),
  };
}
function surround(left: string, right = left, hint = "文字") {
  return (v: EditorView) => {
    const { from, to } = v.state.selection.main,
      doc = v.state.doc;
    const selection = doc.sliceString(from, to);
    const remove =
      from >= left.length &&
      doc.sliceString(from - left.length, from) === left &&
      doc.sliceString(to, to + right.length) === right;
    const body = remove ? selection : selection || hint;
    const start = remove ? from - left.length : from + left.length;
    v.dispatch({
      changes: remove
        ? { from: start, to: to + right.length, insert: body }
        : { from, to, insert: left + body + right },
      selection: { anchor: start, head: start + body.length },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    return true;
  };
}
function prefix(marker: string) {
  return (v: EditorView) => {
    const { from, to } = v.state.selection.main,
      doc = v.state.doc;
    const first = doc.lineAt(from),
      last = doc.lineAt(to > from ? to - 1 : to);
    const lines = doc.sliceString(first.from, last.to).split("\n");
    const pattern = /^(?:#{1,6} |[-*+] (?:\[[ xX]\] )?|\d+\. |> )/;
    const prefixAt = (i: number) => (marker === "1. " ? i + 1 + ". " : marker);
    const remove = lines.every(
      (line, i) => line.match(pattern)?.[0] === prefixAt(i),
    );
    const insert = lines
      .map((s, i) => (remove ? "" : prefixAt(i)) + s.replace(pattern, ""))
      .join("\n");
    v.dispatch({
      changes: { from: first.from, to: last.to, insert },
      selection: { anchor: first.from + insert.length },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    return true;
  };
}
function block(v: EditorView, text: string) {
  const { from, to } = v.state.selection.main,
    doc = v.state.doc;
  const insert =
    (doc.lineAt(from).from === from ? "" : "\n") +
    text +
    (doc.lineAt(to).to !== to && !text.endsWith("\n") ? "\n" : "");
  v.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + insert.length },
    scrollIntoView: true,
    userEvent: "input.insert",
  });
  v.focus();
}
const bold = surround("**"),
  italic = surround("*"),
  link = surround("[", "](https://)", "链接文字");
type Action = [LucideIcon, string, (view: EditorView) => unknown, string?];
const tools: Action[][] = [
  [
    [Undo2, "撤销", undo, "Ctrl Z"],
    [Redo2, "重做", redo, "Ctrl Shift Z"],
  ],
  [
    [Heading2, "二级标题", prefix("## ")],
    [Heading3, "三级标题", prefix("### ")],
    [Bold, "加粗", bold, "Ctrl B"],
    [Italic, "斜体", italic, "Ctrl I"],
    [Strikethrough, "删除线", surround("~~")],
  ],
  [
    [List, "无序列表", prefix("- ")],
    [ListOrdered, "有序列表", prefix("1. ")],
    [SquareCheckBig, "任务列表", prefix("- [ ] ")],
    [Quote, "引用", prefix("> ")],
  ],
  [
    [Link2, "插入链接", link, "Ctrl K"],
    [Table2, "插入表格", (v) => block(v, snippets.表格)],
    [CodeXml, "插入代码块", surround("\n```text\n", "\n```\n", "代码")],
  ],
];
type Props = {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onUploadingChange: (busy: boolean) => void;
  pick: () => void;
  controllerRef: RefObject<EditorView | null>;
};
export function insertImage(
  view: EditorView | null,
  url: string,
  alt = "图片说明",
) {
  if (view)
    block(
      view,
      "![" +
        (alt || "图片说明").replace(/[[\]\\\n]/g, " ") +
        "](" +
        url +
        ")\n",
    );
}
export function MarkdownPad({
  value,
  disabled,
  onChange,
  onUploadingChange,
  controllerRef,
  pick,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<{
    files: File[];
    reason: string;
  } | null>(null);
  const busy = useRef(false);
  const resumeTyping = useRef(false);
  const latest = useRef({ value, onChange, onUploadingChange, disabled });
  useLayoutEffect(() => {
    latest.current = { value, onChange, onUploadingChange, disabled };
  });
  const upload = useCallback(
    async (files: File[], v: EditorView) => {
      if (latest.current.disabled || busy.current) return;
      busy.current = true;
      resumeTyping.current = true;
      setFailed(null);
      latest.current.onUploadingChange(true);
      let index = 0;
      try {
        for (; index < files.length; index++) {
          const { from, to } = v.state.selection.main;
          const media = await uploadFile(files[index]);
          if (controllerRef.current !== v) return;
          v.dispatch({ selection: { anchor: from, head: to } });
          insertImage(v, media.url);
        }
      } catch (error) {
        // Do not put image errors in useEditor: that blocks the autosave timer.
        if (controllerRef.current === v)
          setFailed({ files: files.slice(index), reason: message(error) });
      } finally {
        busy.current = false;
        if (controllerRef.current === v)
          latest.current.onUploadingChange(false);
      }
    },
    [controllerRef],
  );
  useLayoutEffect(() => {
    const v = new EditorView({
      parent: root.current!,
      doc: latest.current.value,
      extensions: [
        access.of(editable(!latest.current.disabled)),
        EditorView.lineWrapping,
        history(),
        phrases,
        EditorView.contentAttributes.of({
          "aria-label": "Markdown 正文",
          "aria-multiline": "true",
          spellcheck: "false",
        }),
        placeholder("从这里开始写作，输入 / 插入模板…"),
        syntaxHighlighting(colors),
        markdown({ base: markdownLanguage }),
        autocompletion({
          override: [completions],
          activateOnTypingDelay: 60,
          icons: false,
        }),
        search({ top: true }),
        keymap.of([
          { key: "Mod-b", run: bold },
          { key: "Mod-i", run: italic },
          { key: "Mod-k", run: link },
          ...searchKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.domEventHandlers({
          paste(e, v) {
            const files = e.clipboardData && imageFiles(e.clipboardData);
            if (!files?.length) return false;
            e.preventDefault();
            void upload(files, v);
            return true;
          },
          drop(e, v) {
            const files = e.dataTransfer && imageFiles(e.dataTransfer);
            if (!files?.length) return false;
            e.preventDefault();
            const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
            if (pos != null) v.dispatch({ selection: { anchor: pos } });
            void upload(files, v);
            return true;
          },
        }),
        EditorView.updateListener.of((u) => {
          if (
            u.docChanged &&
            !u.transactions.some((t) => t.annotation(external))
          )
            latest.current.onChange(u.state.doc.toString());
        }),
      ],
    });
    controllerRef.current = v;
    return () => {
      controllerRef.current = null;
      v.destroy();
    };
  }, [controllerRef, upload]);
  useLayoutEffect(() => {
    const v = controllerRef.current;
    if (v && v.state.doc.toString() !== value)
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: value },
        annotations: [external.of(true), Transaction.addToHistory.of(false)],
      });
  }, [controllerRef, value]);
  useLayoutEffect(() => {
    controllerRef.current?.dispatch({
      effects: access.reconfigure(editable(!disabled)),
    });
    if (!disabled && resumeTyping.current) {
      resumeTyping.current = false;
      controllerRef.current?.focus();
    }
  }, [controllerRef, disabled]);
  function run(fn: Action[2]) {
    const v = controllerRef.current;
    if (!v || disabled) return;
    v.focus();
    fn(v);
  }
  return (
    <div className="pad-column">
      <div className="pad-tools" role="group" aria-label="Markdown 工具栏">
        {tools.map((group) => (
          <div key={group[0][1]}>
            {group.map(([Icon, title, fn, keys]) => (
              <button
                type="button"
                key={title}
                aria-label={title}
                title={keys ? title + " · " + keys : title}
                onClick={() => run(fn)}
              >
                <Icon />
              </button>
            ))}
          </div>
        ))}
        <div>
          <button
            type="button"
            aria-label="插入图片"
            title="插入图片 · 也可在正文粘贴或拖入，上传后公开可读"
            onClick={pick}
          >
            <ImagePlus />
          </button>
          <label title="插入模板" className="pad-template">
            <Blocks />
            <select
              aria-label="插入模板"
              value=""
              onChange={(e) => run((v) => block(v, snippets[e.target.value]))}
            >
              <option value="" disabled>
                插入模板
              </option>
              {Object.keys(snippets).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            title="查找与替换 · Ctrl F"
            aria-label="查找与替换"
            onClick={() => run(openSearchPanel)}
          >
            <Search />
          </button>
        </div>
      </div>
      {failed && (
        <div role="alert" className="pad-upload-error">
          <span>图片未插入 · {failed.reason}</span>
          {failed.reason.includes("登录") && (
            <a href="/admin/login" target="_blank" rel="noreferrer">
              在新标签页登录
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              const v = controllerRef.current;
              if (v) {
                v.dispatch({
                  selection: { anchor: v.state.selection.main.head },
                });
                void upload(failed.files, v);
              }
            }}
          >
            重试上传
            {failed.files.length > 1
              ? `（剩余 ${failed.files.length} 张）`
              : ""}
          </button>
          <button
            type="button"
            onClick={() => {
              setFailed(null);
              pick();
            }}
          >
            从素材库选择
          </button>
          <button type="button" onClick={() => setFailed(null)}>
            关闭
          </button>
        </div>
      )}
      <div ref={root} className="pad-editor" />
    </div>
  );
}
