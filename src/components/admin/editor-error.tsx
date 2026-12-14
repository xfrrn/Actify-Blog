"use client";
export function EditorError({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return error ? (
    <div
      role="alert"
      className="my-4 rounded-lg border border-destructive/40 p-4 text-sm leading-relaxed"
    >
      <p className="text-destructive">{error}</p>
      <div className="mt-2 flex flex-wrap gap-4">
        <button className="underline underline-offset-4" onClick={retry}>
          重试保存
        </button>
        <a
          className="underline underline-offset-4"
          href="/admin/login"
          target="_blank"
          rel="noreferrer"
        >
          在新标签页登录
        </a>
        <button
          className="underline underline-offset-4"
          onClick={() => {
            if (
              confirm("请先复制需要保留的修改。重新载入将丢弃当前未保存内容。")
            ) {
              sessionStorage.removeItem(
                `actify-draft:${location.pathname.split("/").at(-1)}`,
              );
              location.reload();
            }
          }}
        >
          重新载入
        </button>
      </div>
    </div>
  ) : null;
}
