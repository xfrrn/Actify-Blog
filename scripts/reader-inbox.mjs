// Loopback SMTPS capture for disposable test databases only. Never relays mail.
import { createServer as httpsMail } from "node:tls";
import { createServer } from "node:http";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function certificate(dir) {
  const cert = join(dir, "test.crt");
  if (process.platform === "win32") {
    const output = execFileSync(
      "pwsh",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `
    $rsa=[System.Security.Cryptography.RSA]::Create(2048)
    $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=localhost",$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $names=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $names.AddIpAddress([System.Net.IPAddress]::Loopback)
    $names.AddDnsName("localhost")
    $req.CertificateExtensions.Add($names.Build())
    $x=$req.CreateSelfSigned([datetimeoffset]::Now.AddMinutes(-5),[datetimeoffset]::Now.AddDays(1))
    @{cert=$x.ExportCertificatePem();key=$rsa.ExportPkcs8PrivateKeyPem()}|ConvertTo-Json -Compress
    `,
      ],
      { windowsHide: true, encoding: "utf8" },
    );
    const pair = JSON.parse(output);
    await writeFile(cert, pair.cert);
    return pair;
  }
  const key = join(dir, "test.key");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1,DNS:localhost",
      "-out",
      cert,
      "-keyout",
      key,
    ],
    { stdio: "ignore" },
  );
  return { key: await readFile(key), cert: await readFile(cert) };
}
function decode(s) {
  const split = s.indexOf("\r\n\r\n");
  const headers = s.slice(0, split);
  const text = s.slice(split + 4);
  if (/content-transfer-encoding:\s*base64/i.test(headers))
    return Buffer.from(text, "base64").toString();
  return text
    .replace(/=\r\n/g, "")
    .replace(/=([a-f0-9]{2})/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}
export async function testInbox(port = 0) {
  const uri = new URL(process.env.DATABASE_URL);
  if (uri.hostname !== "127.0.0.1" || !/^\/actify_test_[a-f0-9]+$/.test(uri.pathname))
    throw Error("Disposable loopback database required");
  const dir = await mkdtemp(join(tmpdir(), "actify-inbox-"));
  const letters = new Map(),
    sockets = new Set();
  let smtp, web;
  async function stop() {
    for (const s of sockets) s.destroy();
    for (const server of [web, smtp])
      if (server?.listening) await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  }
  try {
    smtp = httpsMail(await certificate(dir), (s) => {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => {});
      const reply = (v) => s.write(v + "\r\n");
      reply("220 localhost ESMTP");
      let buf = "",
        to = "",
        content = null;
      s.setEncoding("utf8");
      s.on("data", (d) => {
        buf += d;
        while (buf.includes("\r\n")) {
          const i = buf.indexOf("\r\n"),
            line = buf.slice(0, i);
          buf = buf.slice(i + 2);
          if (content !== null) {
            if (line !== ".") {
              content += line + "\r\n";
              continue;
            }
            const code = decode(content).match(/\b\d{8}\b|\b\d{6}\b/)?.[0] || decode(content).match(/\d{6}/)?.[0];
            if (code && to) letters.set(to, { code, time: Date.now() });
            reply(code && to ? "250 accepted" : "550 test codes only");
            content = null;
          } else if (/^EHLO/i.test(line)) {
            reply("250-localhost");
            reply("250 8BITMIME");
          } else if (/^RCPT TO:/i.test(line)) {
            to = line.match(/<([a-z0-9._+-]+@example\.test)>/i)?.[1] || "";
            reply(to ? "250 ok" : "550 test addresses only");
          } else if (/^DATA/i.test(line)) {
            content = "";
            reply("354 end with dot");
          } else if (/^QUIT/i.test(line)) {
            s.end("221 bye\r\n");
            return;
          } else reply("250 ok");
        }
      });
    });
    smtp.listen(0, "127.0.0.1");
    await once(smtp, "listening");
    if (port) {
      web = createServer((req, res) => {
        if (req.headers.host !== "127.0.0.1:" + port || req.url !== "/" || req.method !== "GET") {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy":
            "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
          "x-content-type-options": "nosniff",
        });
        const lines = ["lantern@example.test", "leaf@example.test"].map((address) => {
          const m = letters.get(address),
            ok = m && Date.now() - m.time < 600000;
          return (
            "<article>" + address + "<strong>" + (ok ? m.code : "等待来信") + "</strong></article>"
          );
        });
        res.end(
          '<!doctype html><html lang="zh"><meta name="viewport" content="width=device-width,initial-scale=1"><title>星落湖 · 本机测试收件箱</title><style>body{max-width:480px;margin:12vh auto;background:#14152a;color:#ede5cb;font:16px/1.7 system-ui;padding:18px}h1{color:#ffdaa2}article{border:1px solid #444363;background:#211f38;padding:22px;border-radius:14px;margin-top:15px}strong{display:block;letter-spacing:3px;font-size:24px;color:#a1e8d1}a{color:#ffdaa2}</style><h1>星落湖 · 测试收件箱</h1><p>仅本机预览。使用以下任一测试地址申请验证码，再刷新这个页面。邮件不会发到外网。</p><a href="/">刷新收件箱</a>' +
            lines.join("") +
            "</html>",
        );
      });
      web.listen(port, "127.0.0.1");
      await once(web, "listening");
    }
    return {
      env: {
        ACTIFY_MAIL_ENABLED: "1",
        MAIL_FROM: "actify@example.test",
        SMTP_URL: "smtps://127.0.0.1:" + smtp.address().port,
        NODE_EXTRA_CA_CERTS: join(dir, "test.crt"),
      },
      get: (address) => letters.get(address)?.code,
      stop,
    };
  } catch (e) {
    await stop();
    throw e;
  }
}
