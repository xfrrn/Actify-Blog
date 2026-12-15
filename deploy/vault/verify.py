"""Check an age-decrypted archive from stdin, then write only known files to a new directory."""
import argparse
import datetime as dt
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import tarfile

LIMIT = 56 * 1024 * 1024
UPLOAD = r"uploads/[a-f0-9-]{36}\.(jpg|png|webp|gif)"
FIXED = {"manifest.json", "media.json", "actify.dump", "release.tar.gz", "recovery.json"}
PACK = re.compile(r"media/(\d{4}-\d\d-\d\d)/[0-7]\.age")
HASH = re.compile(r"[0-9a-f]{64}")


def check(ok):
    if not ok:
        raise ValueError("invalid snapshot")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def index_for(files):
    return json.loads(files["packs.json"]) if "packs.json" in files else {"packs": [], "blobs": {}}


def check_index(index, created, hashes):
    check(index["version"] == 1 and index["day"] == created[:10])
    check(set(index["blobs"]) == set(hashes.values()))
    check(all(HASH.fullmatch(h) for h in index["blobs"]))
    refs = set()
    for item in index["packs"]:
        check(set(item) == {"key","sha256","size"} and HASH.fullmatch(item["sha256"]))
        check(type(item["size"]) is int and 0 < item["size"] <= 32 * 1024**2)
        match = PACK.fullmatch(item["key"])
        check(match and item["key"] not in refs)
        age = dt.date.fromisoformat(index["day"]) - dt.date.fromisoformat(match[1])
        check(0 <= age.days <= 28)
        refs.add(item["key"])
    check(refs == set(index["blobs"].values()))


def verify(stream):
    with gzip.GzipFile(fileobj=stream) as compressed:
        raw = compressed.read(LIMIT + 1)
    check(len(raw) <= LIMIT)
    files = {}
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:") as tar:
        for entry in tar:
            check(entry.type == tarfile.REGTYPE and 0 <= entry.size <= LIMIT and not entry.sparse)
            check(entry.name not in files and (entry.name in FIXED or entry.name == "packs.json" or re.fullmatch(UPLOAD, entry.name)))
            files[entry.name] = tar.extractfile(entry).read()
    check(FIXED <= files.keys() and files["actify.dump"].startswith(b"PGDMP"))
    recovery = json.loads(files["recovery.json"])
    manifest = json.loads(files["manifest.json"])
    check(recovery["version"] in (1,2) and re.fullmatch(r"[0-9a-f]{40}", recovery["commit"]))
    check(recovery["manifestSHA256"] == digest(files["manifest.json"]))
    check(recovery["sourceSHA256"] == digest(files["release.tar.gz"]))
    check(recovery["config"]["SITE_ORIGIN"] == "https://actify.cc")
    check(manifest["version"] == 2 and manifest["engine"] == "postgresql")
    check(manifest["createdAt"] == recovery["createdAt"])
    check(dt.datetime.fromisoformat(manifest["createdAt"]).tzinfo is not None)
    rows = json.loads(files["media.json"])
    check(isinstance(rows, list) and len(rows) == recovery["counts"]["media"])
    check(len({row["filename"] for row in rows}) == len(rows))
    hashes = {}
    for row in rows:
        name = "uploads/" + row["filename"]
        check(re.fullmatch(UPLOAD, name) and type(row["size"]) is int and row["size"] > 0)
        check(row["storage"] == "r2" and row["url"] == "https://img.actify.cc/media/" + row["filename"])
        hashes[name] = manifest["files"][name]
        if recovery["version"] == 1:
            check(len(files[name]) == row["size"] and digest(files[name]) == hashes[name])
    check(manifest["files"] == {**hashes, **{k:digest(files[k]) for k in ("actify.dump","media.json")}})
    if recovery["version"] == 2:
        check(set(files) == FIXED | {"packs.json"} and digest(files["packs.json"]) == recovery["packsSHA256"])
        check_index(index_for(files), recovery["createdAt"], hashes)
    else:
        check(set(files) == FIXED | set(hashes))
    return files, recovery


def restore_images(files, target, fetch):
    index = index_for(files)
    hashes = json.loads(files["manifest.json"])["files"]
    wanted = {}
    for row in json.loads(files["media.json"]):
        name = "uploads/" + row["filename"]
        wanted.setdefault(hashes[name], []).append((name, row["size"]))
    for item in index["packs"]:
        raw = fetch(item)
        check(len(raw) <= 24 * 1024**2)
        unique = set()
        with tarfile.open(fileobj=io.BytesIO(raw), mode="r:") as pack:
            for member in pack:
                h = member.name
                check(member.type == tarfile.REGTYPE and not member.sparse and 0 < member.size <= 10*1024**2)
                check(HASH.fullmatch(h) and h not in unique)
                unique.add(h)
                # A shared pack can contain media deleted before this recovery point.
                if index["blobs"].get(h) != item["key"]:
                    continue
                data = pack.extractfile(member).read()
                check(digest(data) == h)
                for name, size in wanted.pop(h):
                    check(len(data) == size)
                    with (target / name).open("xb") as out:
                        out.write(data)
        del raw
    check(not wanted)


def unpack(stream, target, fetch=None):
    files, meta = verify(stream)
    if index_for(files)["packs"]:
        check(fetch is not None)
    target.mkdir(mode=0o700, exist_ok=False)
    (target / "uploads").mkdir(mode=0o700)
    if "packs.json" in files:
        restore_images(files, target, fetch)
    # The native application's import entrypoint must not exist on partial restores.
    manifest = files.pop("manifest.json")
    for name, data in files.items():
        with (target / name).open("xb") as out:
            out.write(data)
    with (target / "manifest.json").open("xb") as out:
        out.write(manifest)
    print("Verified release", meta["commit"][:12], "tables", len(meta["counts"]), "assets", meta["counts"]["media"])


def decrypt(data_path, identity):
    return sp.run(["age", "-d", "-i", "-", str(data_path)], input=identity,
                  stdout=sp.PIPE, stderr=sp.DEVNULL, check=True, timeout=120).stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path, nargs="?")
    parser.add_argument("--daily", type=Path)
    parser.add_argument("--identity", help="Passphrase-protected offline age identity, or - for the local keyring pipe")
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--packs-dir", type=Path)
    options = parser.parse_args()
    if not options.daily:
        # Legacy single-file command with already decrypted input.
        return unpack(sys.stdin.buffer, options.target)
    if options.identity == "-":
        identity = sys.stdin.buffer.read(16384)
    else:
        check(options.identity)
        identity = sp.run(["age", "-d", str(Path(options.identity).resolve())],
                          stdout=sp.PIPE, check=True).stdout
    daily = options.daily.resolve()
    check(daily.stat().st_size <= 32 * 1024**2)
    stream = io.BytesIO(decrypt(daily, identity))
    if options.list:
        files, _ = verify(stream)
        index = index_for(files)
        if index.get("day"):
            check(daily.name == index["day"] + ".age")
        print(json.dumps(index["packs"]))
        return
    root = (options.packs_dir or daily.parent).resolve()

    def fetch(item):
        path = root.joinpath(item["key"])
        check(path.resolve().is_relative_to(root) and path.stat().st_size == item["size"])
        check(digest(path.read_bytes()) == item["sha256"])
        return decrypt(path, identity)
    unpack(stream, options.target, fetch)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        main()
    except Exception:
        sys.exit("Verification failed or output directory unavailable. Do not import.")
