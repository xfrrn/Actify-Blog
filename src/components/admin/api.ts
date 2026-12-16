export async function adminApi<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const imageUpload = path === "media" && init?.method === "POST";
  const timeout = AbortSignal.timeout(imageUpload ? 90000 : 30000);
  const signal = init?.signal
    ? (AbortSignal.any?.([init.signal, timeout]) ?? init.signal)
    : timeout;
  let response: Response;
  try {
    response = await fetch(`/api/admin/${path}`, {
      cache: "no-store",
      ...init,
      signal,
    });
  } catch (error) {
    if (!imageUpload || init?.signal?.aborted) throw error;
    throw new Error(
      timeout.aborted
        ? "上传超时，请先检查素材库。"
        : "网络连接中断，请先检查素材库。",
    );
  }
  const body = await response.json().catch(() => null);
  if (imageUpload && !response.ok) {
    const hints: Record<number, string> = {
      401: "请在新标签页登录后重试。",
      403: "上传请求被拒绝，请检查登录状态或网络。",
      413: "上传请求过大，请缩小图片后再粘贴。",
      429: "上传过于频繁，请稍后重试。",
    };
    throw new Error(
      `HTTP ${response.status} · ${body?.error || hints[response.status] || "未确认上传结果，请先检查素材库。"}`,
    );
  }
  if (!response.ok)
    throw new Error(
      body?.error || `请求失败（HTTP ${response.status}），请稍后重试。`,
    );
  return body as T;
}
export const jsonBody = (body: unknown, method = "PATCH"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
export function message(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}
