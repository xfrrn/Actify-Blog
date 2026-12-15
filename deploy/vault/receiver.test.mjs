import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { accept } from "./receiver.mjs";

const now = Date.parse("2026-12-15T02:15:00Z");
const pair = await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
const hash = b => createHash("sha256").update(b).digest("hex");
async function make(body = "encrypted", when = now, url = "/v1", wrong = false) {
  const time = Math.floor(when / 1000).toString();
  const sha = hash(wrong ? "other" : body);
  const scope = url.startsWith("/v2/") ? ["actify-v2",url] : ["actify-v1"];
  const signature = await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pair.privateKey,
    Buffer.from([...scope,time,body.length,sha].join("\n")));
  return new Request("https://example.org"+url, {method:"PUT", body, headers: {
    "x-vault-sha256":sha, "x-vault-time":time, "x-vault-signature":Buffer.from(signature).toString("base64"),
    "content-length":String(body.length)
  }});
}
function store(expectedKey="daily/2026-12-15.age") {
  return {
    reads:0, writes:0, object:null,
    async head() { this.reads++; return this.object; },
    async put(key, data, opts) {
      assert.equal(key, expectedKey);
      assert.equal(opts.onlyIf.get("If-None-Match"),"*");
      const sha = hash(Buffer.from(await new Response(data).arrayBuffer()));
      if (sha !== opts.sha256) throw Error("bad digest");
      if (this.object) return null;
      this.writes++;
      return this.object = {size:9, checksums:{sha256:Buffer.from(sha,"hex")}};
    }
  };
}
test("no read/overwrite path, oversized, invalid and stale requests do not reach R2", async () => {
  const s = store();
  const large = await make(), forged = await make();
  large.headers.set("content-length", String(32*1024*1024 + 1));
  forged.headers.set("x-vault-sha256",hash("forged"));
  for (const r of [large, forged, await make("encrypted",now-301000),await make("encrypted",now,"/v1?key=other"),
    ...["GET","HEAD","DELETE","POST"].map(method=>new Request("https://example.org/v1",{method}))]) {
    assert.ok((await accept(r,s,pair.publicKey,now)).status >= 400);
  }
  assert.equal(s.reads+s.writes,0);
});
test("same day retries match only the original bytes, concurrent writes cannot replace them", async () => {
  const s = store();
  const pairRequests = await Promise.all([make(),make("different")]);
  const responses = await Promise.all(pairRequests.map(r=>accept(r,s,pair.publicKey,now)));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  assert.equal(s.writes,1);
  const first = responses[0].ok ? "encrypted" : "different";
  const again = await accept(await make(first),s,pair.publicKey,now);
  assert.deepEqual(await again.json(),{key:"daily/2026-12-15.age",size:9,sha256:hash(first)});
  assert.equal(s.writes,1);
});
test("corruption and replay across midnight are rejected", async () => {
  const s = store(), midnight=Date.parse("2026-12-15T00:00:00Z");
  assert.equal((await accept(await make("encrypted",midnight-1000),s,pair.publicKey,midnight)).status,403);
  assert.equal((await accept(await make("encrypted",now,"/v1",true),s,pair.publicKey,now)).status,503);
  assert.equal(s.writes,0);
});

test("media paths are signed, bounded and isolated from the daily object",async()=>{
  const s=store("media/2026-12-15/7.age");
  const signed=await make("encrypted",now,"/v2/media/7");
  const replay=new Request("https://example.org/v2/media/1",{method:"PUT",body:"encrypted",headers:signed.headers});
  assert.equal((await accept(replay,s,pair.publicKey,now)).status,403);
  for (const path of ["/v2/media/8","/v2/media/00","/v2/media/1?day=other","/v2/media/2026-12-14/7"]) {
    assert.equal((await accept(await make("encrypted",now,path),s,pair.publicKey,now)).status,404);
  }
  assert.equal(s.reads,0);
  assert.equal((await accept(signed,s,pair.publicKey,now)).status,200);
  const retry=await make("encrypted",now,"/v2/media/7");
  const damaged=new Request(retry.url,{method:"PUT",body:"corrupted",headers:retry.headers});
  assert.equal((await accept(damaged,s,pair.publicKey,now)).status,403);
  assert.equal((await accept(await make("different",now,"/v2/media/7"),s,pair.publicKey,now)).status,409);
  assert.equal(s.writes,1);
});
test("confirmation checks hashes and age, never lists keys or returns data", async()=>{
  const s=store();
  const ref={key:"media/2026-11-17/0.age",size:9,sha256:hash("encrypted")};
  const check=async refs=>accept(await make(JSON.stringify(refs),now,"/v2/confirm"),s,pair.publicKey,now);
  assert.equal((await check([ref])).status,409);
  s.object={size:9,checksums:{sha256:Buffer.from(ref.sha256,"hex")}};
  const result=await check([ref]);
  assert.deepEqual(await result.json(),{confirmed:1,sha256:hash(JSON.stringify([ref]))});
  assert.equal((await check([{...ref,sha256:hash("bad")}])).status,409);
  assert.equal((await check(Array(21).fill(ref))).status,400);
  for (const key of ["daily/2026-12-15.age","media/2026-11-16/0.age","media/2026-12-16/1.age"]) {
    assert.equal((await check([{...ref,key}])).status,400);
  }
  assert.equal(s.writes,0);
});
