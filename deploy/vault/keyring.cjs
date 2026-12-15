// Run on the recovery PC, never on the blog server. Private material stays off stdout.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { Entry } = require("@napi-rs/keyring");
const entry = new Entry("Actify-Blog Vault", "actify-vault-cc-v1");
const [, , action, file, dest] = process.argv;
function run(exe, args, input, cfg = {}) {
  const r = spawnSync(exe, args, {input, windowsHide:true, maxBuffer:64*1024*1024, ...cfg});
  if (r.status !== 0) throw new Error("command failed");
  return r.stdout;
}
try {
  const pin = path.resolve("recipient.txt");
  let key = entry.getPassword();
  if (!key && action === "init" && !fs.existsSync(pin)) {
    const secret = run("age-keygen", []).toString("ascii").split(/\r?\n/).filter(line => line.startsWith("AGE-SECRET-KEY-"));
    if (secret.length !== 1) throw new Error();
    entry.setPassword(secret[0]);
    key = entry.getPassword();
    if (key !== secret[0]) throw new Error();
  }
  if (!key) throw new Error();
  const input = Buffer.from(key + "\n");
  const recipient = run("age-keygen", ["-y"], input).toString("ascii").trim();
  if (action === "init" && !fs.existsSync(pin)) {
    fs.writeFileSync(pin, recipient+"\n", {flag:"wx",mode:0o600});
  }
  if (recipient !== fs.readFileSync(pin, "ascii").trim()) throw new Error();
  if ((action === "plan" || (action === "open" && dest)) && file) {
    const args = [path.join(__dirname,"verify.py"), "--identity","-","--daily",path.resolve(file)];
    args.push(action === "plan" ? "--list" : path.resolve(dest));
    run("python",args,input,{stdio:["pipe","inherit","inherit"]});
  } else if (action === "export" && file && !fs.existsSync(file)) {
    // age reads the passphrase twice from the interactive terminal.
    const wrapped = run("age", ["-p","-a"], input, {windowsHide:false,stdio:["pipe","pipe","inherit"]});
    if (!wrapped.toString("ascii").startsWith("-----BEGIN AGE ENCRYPTED FILE-----")) throw new Error();
    fs.writeFileSync(file, wrapped, {flag:"wx", mode:0o600});
    console.log("Encrypted key exported. Verify it offline and store your passphrase separately.");
  } else if (action === "init" || action === "check") {
    const data = Buffer.from("actify-vault-test");
    const enc = run("age",["-a","-r",recipient],data);
    const name = path.resolve("key-check-"+require("node:crypto").randomUUID()+".age");
    fs.writeFileSync(name,enc,{flag:"wx",mode:0o600});
    try {
      if (!run("age",["-d","-i","-",name],input).equals(data)) throw new Error();
    } finally { fs.unlinkSync(name); }
    console.log("Windows recovery key verified.");
  } else throw new Error();
  input.fill(0);
} catch {
  console.error("Vault operation aborted. Check the Windows account, recipient pin, age v1.4+, input and fresh output path.");
  process.exitCode=1;
}
