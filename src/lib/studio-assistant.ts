import { z } from "zod";
import { CmsError } from "./cms-store.ts";
function config(env: NodeJS.ProcessEnv) {
  const {
    STUDIO_AI_ENDPOINT: endpoint,
    STUDIO_AI_MODEL: model,
    STUDIO_AI_TOKEN: token,
  } = env;
  if (!endpoint || !model || !token || env.STUDIO_AI_ENABLED !== "1")
    return null;
  const url = z.url().safeParse(endpoint);
  if (!url.success) return null;
  const target = new URL(url.data);
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.search ||
    target.hash
  )
    return null;
  return { target, model, token };
}
export function assistantInfo(env: NodeJS.ProcessEnv = process.env) {
  const provider = config(env);
  return provider
    ? { model: provider.model, host: provider.target.hostname }
    : null;
}
export async function suggest(
  input: unknown,
  env: NodeJS.ProcessEnv = process.env,
  request = fetch,
) {
  const provider = config(env);
  if (!provider)
    throw new CmsError(503, "尚未配置模型，仍可复制指令给 Codex。");
  const { prompt } = z
    .object({
      prompt: z.string().trim().min(1).max(30000),
      confirm: z.literal(true),
      model: z.literal(provider.model),
      host: z.literal(provider.target.hostname),
    })
    .parse(input);
  try {
    const result = await request(provider.target, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + provider.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 4096,
        stream: false,
      }),
      signal: AbortSignal.timeout(22000),
      redirect: "error",
      cache: "no-store",
    });
    if (!result.ok) throw Error();
    const response = await result.json();
    return {
      text: z
        .string()
        .min(1)
        .max(60000)
        .parse(response.choices?.[0]?.message?.content),
    };
  } catch {
    throw new CmsError(502, "未取得模型结果，请先核对服务端记录和费用。");
  }
}
