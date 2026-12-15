// Workerd with an ephemeral Miniflare R2 binding, no production network or credentials.
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {createHash,generateKeyPairSync,sign,randomBytes} = require("node:crypto");
const {Miniflare,convertV4MiniflareOptions} = require("miniflare");
test("workerd accepts bounded media and proves pack receipts without serving their contents",async()=>{
  const pair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const publicKey=pair.publicKey.export({type:"spki",format:"der"}).toString("base64");
  const source=readFileSync(path.join(__dirname,"receiver.mjs"),"utf8").replace("__UPLOAD_SPKI__",publicKey);
  const options={host:"127.0.0.1",cf:false,workers:[{name:"vault-test",modules:true,script:source,compatibilityDate:"2026-12-01",r2Buckets:["VAULT"]}]};
  const mf=new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options);
  const root="https://example.invalid";
  async function put(route,data) {
    const sha=createHash("sha256").update(data).digest("hex");
    const time=Math.floor(Date.now()/1000).toString();
    const parts=["actify-v2",route,time,data.length,sha];
    const sig=sign("sha256",Buffer.from(parts.join("\n")),{key:pair.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64");
    return mf.dispatchFetch(root+route,{method:"PUT",body:data,headers:{
      "x-vault-time":time,"x-vault-signature":sig,"x-vault-sha256":sha,"content-length":String(data.length),
    }});
  }
  try {
    const data=randomBytes(2*1024*1024);
    const response=await put("/v2/media/0",data);
    assert.equal(response.status,200);
    const receipt=await response.json();
    assert.equal(receipt.size,data.length);
    assert.match(receipt.key,/^media\/\d{4}-\d\d-\d\d\/0\.age$/);
    const check=await put("/v2/confirm",Buffer.from(JSON.stringify([receipt])));
    assert.equal(check.status,200);
    assert.equal((await check.json()).confirmed,1);
    for(let i=0;i<5;i++) {
      const retry = await put("/v2/media/0",data);
      assert.equal(retry.status,200);
      assert.deepEqual(await retry.json(),receipt);
    }
    assert.equal((await put("/v2/media/0",Buffer.from("replacement"))).status,409);
    assert.equal((await mf.dispatchFetch(root+"/v2/media/0")).status,404);
    const bucket=await mf.getR2Bucket("VAULT","vault-test");
    const object=await bucket.get(receipt.key);
    assert.ok(Buffer.from(await object.arrayBuffer()).equals(data));
  } finally { await mf.dispose(); }
});
