import assert from "node:assert/strict";
import test from "node:test";
import { writeR2Image } from "../../src/lib/r2.ts";

test("restore writes a missing media object once and never replaces a different file", async t => {
  const file = "0d907f1e-ff37-4dff-84b3-f339a1eecba3.png";
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMwFnIBAAEFAIpDbsU6AAAAAElFTkSuQmCC","base64");
  const url = "https://img.example.org/media/" + file;
  Object.assign(process.env,{
    R2_ENDPOINT:"https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com",
    R2_BUCKET:"drill-only",R2_PUBLIC_URL:"https://img.example.org",
    R2_ACCESS_KEY_ID:"synthetic", R2_SECRET_ACCESS_KEY:"synthetic"
  });
  let object, writes=0;
  t.mock.method(globalThis,"fetch",async request=>{
    assert.equal(new URL(request.url).pathname,"/drill-only/media/"+file);
    if (request.method === "GET") return new Response(object);
    assert.equal(request.method,"PUT");
    assert.equal(request.headers.get("if-none-match"),"*");
    if (object) return new Response(null,{status:412});
    object=Buffer.from(await request.arrayBuffer());
    writes++;
    return new Response(null,{status:200});
  });
  assert.equal(await writeR2Image(file,"image/png",bytes,url),url);
  assert.deepEqual(object,bytes);
  assert.equal(await writeR2Image(file,"image/png",bytes,url),url);
  await assert.rejects(writeR2Image(file,"image/png",Buffer.from("different"),url),/未覆盖/);
  assert.deepEqual(object,bytes);
  assert.equal(writes,1);
});
