"""One client-encrypted, server-dated Actify snapshot. Run only via the systemd unit."""
import base64
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import tarfile
from urllib.parse import urlsplit

import boto3
from botocore.config import Config
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
import requests

HERE = Path(__file__).resolve().parent
# systemd runs Python in isolated mode. Only load the companion module from this root-owned directory.
sys.path.insert(0, str(HERE))
import incremental
CONFIG = Path("/etc/actify-vault")
STATE = Path("/var/lib/actify-vault")
WEB = "seo-actify-blog-web-1"
REPO = "/srv/apps/actify-blog/repo"
MAX = 32 * 1024 * 1024
SKIP = ("reader_keys", "reader_challenges", "sessions", "rate_limits")
KEEP = ("SITE_ORIGIN", "R2_PUBLIC_URL", "MEDIA_STORAGE", "LAKE_AI_MASTER_KEY",
        "READER_MAIL_MASTER_KEY", "LAKE_AI_BASE_URL", "PLAUSIBLE_DOMAIN",
        "PLAUSIBLE_ORIGIN", "GOOGLE_SITE_VERIFICATION")
stage = "preflight"


def require(test):
    if not test:
        raise ValueError("invalid backup state")


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def utc():
    return dt.datetime.now(dt.timezone.utc)


def command(args, data=None):
    return sp.run(args, input=data, stdout=sp.PIPE, stderr=sp.DEVNULL,
                  check=True, timeout=150).stdout


def runtime():
    fmt = '{{json .Config.Env}}'
    env = dict(item.split("=", 1) for item in json.loads(command(
        ["docker", "inspect", "-f", fmt, WEB])) if "=" in item)
    rev = command(["docker", "inspect", "-f",
                   '{{index .Config.Labels "org.opencontainers.image.revision"}}', WEB]).decode().strip()
    require(re.fullmatch("[a-f0-9]{40}", rev))
    require(env["SITE_ORIGIN"] == "https://actify.cc" and env["MEDIA_STORAGE"] == "r2")
    require(urlsplit(env["DATABASE_URL"]).path == "/actify_blog" and env["R2_BUCKET"] == "blog")
    require(env["R2_PUBLIC_URL"].rstrip("/") == "https://img.actify.cc")
    require(re.fullmatch(r"https://[0-9a-f]{32}\.r2\.cloudflarestorage\.com/?", env["R2_ENDPOINT"]))
    return env, rev


def assets(env, rows, day):
    s3 = boto3.client("s3", endpoint_url=env["R2_ENDPOINT"], region_name="auto",
                      aws_access_key_id=env["R2_ACCESS_KEY_ID"], aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
                      config=Config(signature_version="s3v4", connect_timeout=5, read_timeout=20,
                                    retries={"max_attempts": 2}))
    catalog = incremental.Catalog(STATE, day, sha((CONFIG / "recipient.txt").read_bytes()), encrypt, upload)
    return incremental.snapshot(s3, rows, catalog, confirm)


def capture(env, day):
    global stage
    stage = "snapshot"
    with sp.Popen(["docker", "exec", "-i", WEB, "node", "-e", (HERE / "snapshot.cjs").read_text()],
                  stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.DEVNULL) as proc:
        try:
            meta = json.loads(proc.stdout.readline(12 * 1024 * 1024))
            require(re.fullmatch("[0-9A-F-]+", meta["snapshot"]))
            counts = meta["counts"]
            require({"content", "site_config", "media", "readers", "revisions"} <= counts.keys())
            require(counts["media"] == len(meta["media"]))
            stage = "pg_dump"
            dump = command(["docker", "exec", "postgres", "sh", "-ec",
                            'exec pg_dump -U "$POSTGRES_USER" -d actify_blog -Fc --no-owner --no-acl "$@"',
                            "pg_dump", "--snapshot=" + meta["snapshot"],
                            *["--exclude-table-data=public." + t for t in SKIP]])
            require(dump.startswith(b"PGDMP") and len(dump) <= MAX)
            require(b"TABLE" in command(["docker", "exec", "-i", "postgres", "pg_restore", "--list"], dump))
            # End the read transaction now, keep the session advisory lock until media copying is done.
            proc.stdin.write(b"commit\n")
            proc.stdin.flush()
            stage = "media"
            files = {"actify.dump": dump, "media.json": encode(meta["media"])}
            hashes_by_path, index = assets(env, meta["media"], day)
        finally:
            proc.stdin.close()
            require(proc.wait(timeout=12) == 0)
    return files, {name: 0 if name in SKIP else count for name, count in counts.items()}, hashes_by_path, index


def pack(files, counts, env, rev, created, source, media_hashes=None, index=None):
    files = dict(files)
    manifest = dict(version=2, engine="postgresql", createdAt=created,
                    files={name: sha(data) for name, data in files.items()})
    if index is not None:
        manifest["files"].update(media_hashes)
        files["packs.json"] = encode(index)
    files["manifest.json"] = encode(manifest)
    files["release.tar.gz"] = source
    files["recovery.json"] = encode(dict(version=2 if index is not None else 1,
        packsSHA256=sha(files["packs.json"]) if index is not None else None, commit=rev, createdAt=created, counts=counts,
        config={key: env[key] for key in KEEP if env.get(key)}, excluded=list(SKIP),
        sourceSHA256=sha(source), manifestSHA256=sha(files["manifest.json"])))
    require(sum(map(len, files.values())) < 48 * 1024 * 1024)
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz", compresslevel=3) as archive:
        for name, data in files.items():
            item = tarfile.TarInfo(name)
            item.size, item.mode = len(data), 0o600
            archive.addfile(item, io.BytesIO(data))
    return buffer.getvalue()


def build(day):
    global stage
    created = utc().isoformat()
    env, rev = runtime()
    stage = "release"
    source = command(["git", "-C", REPO, "archive", "--format=tar.gz", rev])
    require(0 < len(source) <= MAX)
    files, counts, media_hashes, index = capture(env, day)
    require(runtime() == (env, rev))
    stage = "encrypt"
    require(utc().date().isoformat() == day == created[:10])
    archive = pack(files, counts, env, rev, created, source, media_hashes, index)
    return encrypt(archive)


def encrypt(archive):
    global stage
    encrypted = command([str(HERE / "age"), "-a", "-R", str(CONFIG / "recipient.txt")], archive)
    require(encrypted.startswith(b"-----BEGIN AGE ENCRYPTED FILE-----"))
    stage = "size-limit"
    require(0 < len(encrypted) <= MAX)
    return encrypted


def atomic(path, data):
    temp = path.with_suffix(".tmp")
    temp.write_bytes(data)
    os.replace(temp, path)


def signed_put(data, day, path):
    global stage
    stage = "signature"
    now = utc()
    require(day == now.date().isoformat())
    url = (CONFIG / "endpoint").read_text().strip()
    require(re.fullmatch(r"https://actify-vault-[a-f0-9]{12}\.[a-z0-9-]+\.workers\.dev/v1", url))
    key = serialization.load_pem_private_key((CONFIG / "upload.pem").read_bytes(), password=None)
    ts, digest = str(int(now.timestamp())), sha(data)
    url = url.removesuffix("/v1") + path
    scope = ["actify-v1"] if path == "/v1" else ["actify-v2", path]
    msg = "\n".join([*scope, ts, str(len(data)), digest]).encode()
    r, s = utils.decode_dss_signature(key.sign(msg, ec.ECDSA(hashes.SHA256())))
    sig = base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode()
    stage = "upload"
    with requests.Session() as session:
        session.trust_env = False
        response = session.put(url, data=data, headers={"X-Vault-Time": ts,
            "X-Vault-SHA256": digest, "X-Vault-Signature": sig, "Content-Type": "application/octet-stream"},
            timeout=(10, 90), allow_redirects=False)
    stage = "receipt-" + str(response.status_code)
    require(response.status_code == 200)
    return response.json()


def confirm(refs, day):
    payload = encode(refs)
    require(signed_put(payload, day, "/v2/confirm") == {"confirmed": len(refs), "sha256": sha(payload)})


def upload(data, day, slot=None):
    path = "/v1" if slot is None else f"/v2/media/{slot}"
    name = f"daily/{day}.age" if slot is None else f"media/{day}/{slot}.age"
    expected = {"key": name, "size": len(data), "sha256": sha(data)}
    require(signed_put(data, day, path) == expected)
    return dict(expected, confirmedAt=utc().isoformat())


def main():
    global stage
    os.umask(0o077)
    day = utc().date().isoformat()
    latest = STATE / "latest.json"
    pending = STATE / (day + ".age")
    # Retrying the same ciphertext also handles a lost HTTP acknowledgement.
    for item in STATE.glob("????-??-??.age"):
        if item != pending and re.fullmatch(r"\d{4}-\d{2}-\d{2}\.age", item.name):
            item.unlink()
    if latest.exists() and json.loads(latest.read_bytes())["key"] == "daily/" + day + ".age":
        pending.unlink(missing_ok=True)
        print("Already confirmed", day)
        return
    if not pending.exists():
        atomic(pending, build(day))
    encrypted = pending.read_bytes()
    require(encrypted.startswith(b"-----BEGIN AGE ENCRYPTED FILE-----") and len(encrypted) <= MAX)
    receipt = upload(encrypted, day)
    stage = "receipt-save"
    atomic(latest, encode(receipt))
    pending.unlink()
    print("Confirmed", receipt["key"], receipt["size"], "bytes")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Actify backup failed:", stage, type(error).__name__, file=sys.stderr)
        sys.exit(1)
