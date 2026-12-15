// Starts a NEW disposable loopback-only PG cluster. Never connects to the site or the preview.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { Client } = require("pg");
const assert = require("node:assert/strict");
const [dir, tools, restore] = process.argv.slice(2).map(p=>path.resolve(p));
const working = path.join(dir,"drill");
const pgdata = path.join(working,"cluster");
const port = require("node:crypto").randomInt(49000,62000);
const common = {host:"127.0.0.1", port, database:"postgres",user:"vault_owner",
  password:randomBytes(24).toString("hex"), connectionTimeoutMillis:5000, ssl:false};
const limited = {...common, user:"vault_restore",database:"restored",password:randomBytes(24).toString("hex")};
const exe = name => path.join(tools,name+(process.platform==="win32"?".exe":""));
let stage = "new directory";
function run(binary,args,extra={}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG|DATABASE_URL/i.test(k)));
  // The Windows postgres child must not inherit a pipe that blocks pg_ctl's parent.
  const r = spawnSync(binary,args,{env:{...env,...extra},cwd:working,windowsHide:true,stdio:"ignore",timeout:120000});
  if (r.status !== 0) throw Error();
}
async function client(opts, fn) {
  const db = new Client(opts);
  await db.connect();
  try { await fn(db); } finally { await db.end(); }
}
async function main() {
  const meta = JSON.parse(fs.readFileSync(path.join(dir,"recovery.json")));
  fs.mkdirSync(working,{mode:0o700});
  stage = "initdb";
  const pw = path.join(working,"init.pw");
  fs.writeFileSync(pw,common.password+"\n",{flag:"wx",mode:0o600});
  try {
    run(exe("initdb"), ["-D",pgdata,"-U",common.user,"--pwfile="+pw,"--no-locale","-E","UTF8","-A","scram-sha-256","--no-sync"]);
  } finally { fs.unlinkSync(pw); }
  stage = "pg_ctl";
  const ctl = (...args)=>run(exe("pg_ctl"),["-D",pgdata,"-w","-t","45",...args]);
  try {
    ctl("start","-l",path.join(working,"pg.log"),"-o","-h 127.0.0.1 -p "+port+" -c log_min_error_statement=panic");
    stage = "restricted role";
    await client(common,async db=>{
      await db.query("CREATE ROLE vault_restore LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '"+limited.password+"'");
      await db.query("CREATE DATABASE restored OWNER vault_restore TEMPLATE template0");
    });
    stage = "pg_restore";
    run(restore,["-h",limited.host,"-p",String(port),"-U",limited.user,"-d",limited.database,
      "--no-password","--single-transaction","--exit-on-error","--no-owner","--no-acl",path.join(dir,"actify.dump")],
      {PGPASSWORD:limited.password,PGCONNECT_TIMEOUT:"5"});
    stage = "verify tables";
    await client(limited,async db=>{
      const {rows} = await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
      assert.deepEqual(rows.map(r=>r.tablename).sort(),Object.keys(meta.counts).sort());
      for (const {tablename:name} of rows) {
        assert.match(name,/^[a-z][a-z0-9_]*$/);
        const count = (await db.query('SELECT count(*) AS n FROM public."' + name + '"')).rows[0].n;
        assert.equal(Number(count),meta.counts[name]);
        if (["reader_challenges","reader_keys","sessions","rate_limits"].includes(name)) assert.equal(Number(count),0);
      }
      const media = (await db.query("SELECT * FROM media ORDER BY id")).rows;
      assert.deepEqual(media, JSON.parse(fs.readFileSync(path.join(dir,"media.json"))));
      console.log("Recovered into a new isolated PostgreSQL cluster.", rows.length, "tables matched. Media rows:", media.length);
    });
  } finally {
    if (fs.existsSync(path.join(pgdata,"postmaster.pid"))) ctl("stop","-m","fast");
  }
}
main().catch(()=>{ console.error("Recovery drill failed:",stage); process.exitCode=1; });
