// Read-only, called by Vault.ps1 after the Cloudflare account check.
// Never evaluate a command, hostname or filesystem path supplied by a backup.
const fs = require("node:fs");
const path = require("node:path");
const {createHash,randomUUID} = require("node:crypto");
const {spawnSync} = require("node:child_process");
const {strict:assert} = require("node:assert");
const hash = b => createHash("sha256").update(b).digest("hex");
const cli = path.resolve(process.env.NODE_PATH,"cf/bin/cf");
const bucket = "actify-vault-cc";
const root = fs.realpathSync(".");
function get(key,size,pinned) {
  const media = /^media\/\d{4}-\d\d-\d\d\/[0-7]\.age$/.test(key);
  assert(media || /^daily\/\d{4}-\d\d-\d\d\.age$/.test(key));
  assert(Number.isSafeInteger(size) && size > 0 && size <= 32*1024*1024);
  const file = path.join(root,media ? key : path.basename(key));
  const dir = path.dirname(file);
  if (media) {
    assert.match(pinned,/^[0-9a-f]{64}$/);
    for (const parent of [path.dirname(dir),dir]) {
      if (!fs.existsSync(parent)) fs.mkdirSync(parent,{mode:0o700});
      assert.equal(fs.realpathSync(parent),parent);
    }
  } else if (fs.existsSync(file+".sha256")) {
    pinned = fs.readFileSync(file+".sha256","ascii").trim();
  }
  if (fs.existsSync(file)) {
    assert.equal(fs.realpathSync(file),file);
    assert.equal(fs.statSync(file).size,size);
    assert.equal(hash(fs.readFileSync(file)),pinned);
    if (media) return pinned;
  }
  for (let attempt=0; attempt<3; attempt++) {
    const r=spawnSync(process.execPath,[cli,"r2","objects","get",key,"--bucket-name",bucket],
      {stdio:["ignore","pipe","pipe"],windowsHide:true,maxBuffer:34*1024*1024,timeout:150000});
    if (r.status !== 0) continue;
    const data=r.stdout;
    assert.equal(data.length,size);
    assert.ok(data.subarray(0,40).toString("ascii").startsWith("-----BEGIN AGE ENCRYPTED FILE-----"));
    const sha=hash(data);
    if (pinned) assert.equal(sha,pinned);
    if (!fs.existsSync(file)) {
      const tmp=file+"."+randomUUID()+".part";
      fs.writeFileSync(tmp,data,{flag:"wx",mode:0o600});
      try { fs.linkSync(tmp,file); } finally { fs.unlinkSync(tmp); }
    }
    if (!media && !fs.existsSync(file+".sha256")) fs.writeFileSync(file+".sha256",sha,{flag:"wx",mode:0o600});
    return sha;
  }
  throw Error();
}
try {
  const [day,size] = process.argv.slice(2);
  assert.match(day,/^\d{4}-\d\d-\d\d$/);
  const daily = path.join(root,day+".age");
  const sha = get("daily/"+day+".age",Number(size));
  const plan = spawnSync(process.execPath,[path.join(__dirname,"keyring.cjs"),"plan",daily],
    {stdio:["ignore","pipe","pipe"],windowsHide:true,encoding:"utf8",maxBuffer:1024*1024});
  assert.equal(plan.status,0);
  const refs=JSON.parse(plan.stdout);
  assert(Array.isArray(refs) && refs.length<=29*8);
  for (const item of refs) get(item.key,item.size,item.sha256);
  console.log(JSON.stringify({Ciphertext:daily,Bytes:Number(size),SHA256:sha,MediaPacks:refs.length,
    MediaBytes:refs.reduce((s,item)=>s+item.size,0)}));
} catch {
  console.error("Could not verify the daily object or all its encrypted media packs. No files were replaced.");
  process.exitCode=1;
}
