// Per UTC day: one daily recovery point and eight bounded media slots.
// No read/list/delete API. Confirmations require an exact ciphertext receipt.
const spki = "__UPLOAD_SPKI__";
const limit = 32 * 1024 * 1024;
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const hex = value => Array.from(new Uint8Array(value), b => b.toString(16).padStart(2, "0")).join("");
const empty = status => new Response(null, {status, headers: {"cache-control":"no-store"}});
let verifier;

async function retryHash(request) {
  // Replying to HEAD metadata alone can reset a still-streaming PUT on the client.
  if (typeof crypto.DigestStream === "function") {
    const stream = new crypto.DigestStream("SHA-256");
    const [,digest] = await Promise.all([request.body.pipeTo(stream),stream.digest]);
    return hex(digest);
  }
  // Standard Web Crypto for the Node test runner.
  return hex(await crypto.subtle.digest("SHA-256",await request.arrayBuffer()));
}

async function confirm(request, bucket, sha, day) {
  const bytes = await request.arrayBuffer();
  if (hex(await crypto.subtle.digest("SHA-256",bytes)) !== sha) return empty(403);
  let refs;
  try { refs = JSON.parse(new TextDecoder().decode(bytes)); } catch { return empty(400); }
  if (!Array.isArray(refs) || !refs.length || refs.length > 20) return empty(400);
  for (const ref of refs) {
    const match = /^media\/(\d{4}-\d\d-\d\d)\/[0-7]\.age$/.exec(ref?.key);
    const age = match && (Date.parse(day) - Date.parse(match[1])) / 86400000;
    if (!match || !Number.isInteger(age) || age < 0 || age > 28 ||
        !Number.isInteger(ref.size) || ref.size < 1 || ref.size > limit ||
        !/^[a-f0-9]{64}$/.test(ref.sha256)) return empty(400);
  }
  // Keep below Workers' concurrent connection limit.
  for (let i=0; i<refs.length; i+=4) {
    const ok = await Promise.all(refs.slice(i,i+4).map(async ref => {
      const obj = await bucket.head(ref.key);
      return obj?.size === ref.size && obj.checksums?.sha256 && hex(obj.checksums.sha256) === ref.sha256;
    }));
    if (!ok.every(Boolean)) return empty(409);
  }
  return Response.json({confirmed:refs.length,sha256:sha},{headers:{"cache-control":"no-store"}});
}

export async function accept(request, bucket, publicKey, now = Date.now()) {
  const url = new URL(request.url);
  const slot = /^\/v2\/media\/([0-7])$/.exec(url.pathname);
  const check = url.pathname === "/v2/confirm";
  if (url.protocol !== "https:" || !(url.pathname === "/v1" || slot || check) || url.search || request.method !== "PUT") return empty(404);
  const h = request.headers;
  const timestamp = h.get("x-vault-time");
  const sha = h.get("x-vault-sha256");
  const length = h.get("content-length");
  const signature = h.get("x-vault-signature");
  if (!request.body || h.has("content-encoding") || !/^[1-9]\d{0,7}$/.test(length) || Number(length) > (check ? 4096 : limit)) return empty(413);
  if (!/^\d{10}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300 ||
      !/^[a-f0-9]{64}$/.test(sha) || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return empty(403);
  const day = new Date(now).toISOString().slice(0,10);
  if (new Date(Number(timestamp) * 1000).toISOString().slice(0,10) !== day) return empty(403);
  const scope = url.pathname === "/v1" ? ["actify-v1"] : ["actify-v2",url.pathname];
  const signed = new TextEncoder().encode([...scope, timestamp, length, sha].join("\n"));
  if (!await crypto.subtle.verify({name:"ECDSA", hash:"SHA-256"}, publicKey, decode(signature), signed)) return empty(403);

  const key = slot ? "media/" + day + "/" + slot[1] + ".age" : "daily/" + day + ".age";
  try {
    if (check) return await confirm(request,bucket,sha,day);
    const previous = await bucket.head(key);
    if (previous) {
      if (await retryHash(request) !== sha) return empty(403);
    } else {
      // R2 checks the SHA-256 on the stream before the conditional write succeeds.
      await bucket.put(key, request.body, {
        onlyIf: new Headers({"If-None-Match":"*"}), sha256:sha,
        httpMetadata:{contentType:"application/octet-stream"}
      });
    }
    const object = previous ?? await bucket.head(key);
    if (!object?.checksums?.sha256 || object.size !== Number(length) || hex(object.checksums.sha256) !== sha) return empty(409);
    return Response.json({key, sha256:sha, size:object.size}, {headers:{"cache-control":"no-store"}});
  } catch { return empty(503); }
}

export default {
  async fetch(request, env) {
    if (request.method !== "PUT") return empty(404);
    verifier ??= crypto.subtle.importKey("spki", decode(spki), {name:"ECDSA", namedCurve:"P-256"}, false, ["verify"]);
    return accept(request, env.VAULT, await verifier);
  }
};
