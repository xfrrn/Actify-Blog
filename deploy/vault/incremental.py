"""Immutable media packs. Catalog files are a disposable upload cache, never a restore dependency."""
import datetime as dt
import hashlib
import io
import json
import os
import re
import tarfile

MIB = 1024 * 1024
PACK_BYTES = 22 * MIB  # leaves space for age armor, padding and headers
SLOTS = 8
MAX_AGE = 28
REFRESH = 24
KEY = re.compile(r"media/(\d{4}-\d\d-\d\d)/([0-7])\.age")
NAME = re.compile(r"[a-f0-9-]{36}\.(jpg|png|webp|gif)")


class DailyLimit(Exception):
    """Confirmed packs survive. Tomorrow's work resumes without a partial recovery point."""


def require(ok):
    if not ok:
        raise ValueError("invalid media state")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def store(path, value):
    tmp = path.with_suffix(path.suffix + ".tmp")
    data = value if isinstance(value, bytes) else json.dumps(value, separators=(",", ":")).encode()
    with tmp.open("wb") as out:
        out.write(data)
        out.flush()
        os.fsync(out.fileno())
    os.replace(tmp, path)


def days(day, key):
    match = KEY.fullmatch(key)
    require(match)
    return (dt.date.fromisoformat(day) - dt.date.fromisoformat(match[1])).days


class Catalog:
    def __init__(self, state, day, recipient, encrypt, put):
        self.day, self.pin = day, recipient
        self.encrypt, self.put = encrypt, put
        self.path = state / "catalog.json"
        self.pending = state / "media-pending.json"
        self.payload = state / "media-pending.age"
        cache = json.loads(self.path.read_bytes()) if self.path.exists() else {}
        self.seen, self.packs, self.index = {}, {}, {}
        if cache.get("recipient") == recipient:
            self.seen = cache["seen"]
            self.packs = {k: v for k, v in cache["packs"].items() if 0 <= days(day, k) <= MAX_AGE}
        if self.pending.exists():
            plan = json.loads(self.pending.read_bytes())
            if plan["day"] == day:
                require(plan["recipient"] == self.pin)
                self.send(plan)
            else:
                self.pending.unlink()
                self.payload.unlink(missing_ok=True)
        for key in sorted(self.packs):
            for digest in self.packs[key]["hashes"]:
                self.index[digest] = key

    def save(self):
        store(self.path, {"recipient": self.pin, "seen": self.seen, "packs": self.packs})

    def next_slot(self):
        for slot in range(SLOTS):
            key = f"media/{self.day}/{slot}.age"
            if key not in self.packs:
                return key
        return None

    def send(self, plan):
        key, item = plan["key"], plan["item"]
        require(days(self.day, key) == 0)
        data = self.payload.read_bytes()
        require(len(data) == item["size"] and sha(data) == item["sha256"])
        receipt = self.put(data, self.day, int(KEY.fullmatch(key)[2]))
        require(receipt["key"] == key and receipt["sha256"] == item["sha256"] and receipt["size"] == len(data))
        self.packs[key] = item
        self.save()
        self.pending.unlink()
        self.payload.unlink()
        for digest in item["hashes"]:
            self.index[digest] = key

    def flush(self, batch):
        if not batch:
            return
        key = self.next_slot()
        if key is None:
            raise DailyLimit()
        buffer = io.BytesIO()
        with tarfile.open(fileobj=buffer, mode="w:") as archive:
            for digest, payload in batch.items():
                entry = tarfile.TarInfo(digest)
                entry.size, entry.mode = len(payload), 0o600
                archive.addfile(entry, io.BytesIO(payload))
        cipher = self.encrypt(buffer.getvalue())
        require(0 < len(cipher) <= 32 * MIB)
        plan = {"key": key, "day": self.day, "recipient": self.pin, "item": {
            "hashes": list(batch), "size": len(cipher), "sha256": sha(cipher)}}
        store(self.payload, cipher)
        store(self.pending, plan)
        self.send(plan)
        batch.clear()


def inventory(s3, rows):
    wanted = set()
    for row in rows:
        name = row["filename"]
        require(NAME.fullmatch(name) and name not in wanted)
        require(row["storage"] == "r2" and row["url"] == "https://img.actify.cc/media/" + name)
        require(0 < row["size"] <= 10 * MIB)
        wanted.add(name)
    result = {}
    if wanted:
        for page in s3.get_paginator("list_objects_v2").paginate(Bucket="blog", Prefix="media/"):
            for obj in page.get("Contents", []):
                name = obj["Key"].removeprefix("media/")
                if name in wanted:
                    require(obj["ETag"] and name not in result)
                    result[name] = (obj["ETag"], obj["Size"])
    require(len(result) == len(rows))
    return result


def read_image(s3, name, etag, size):
    obj = s3.get_object(Bucket="blog", Key="media/" + name, IfMatch=etag)
    try:
        require(obj["ContentLength"] == size and obj["ETag"] == etag)
        data = obj["Body"].read(size + 1)
        require(len(data) == size)
        return data
    finally:
        obj["Body"].close()


def snapshot(s3, rows, catalog, confirm):
    # The R2 ETag is used only to avoid redundant downloads, not as an integrity hash.
    current = inventory(s3, rows)
    cache = catalog
    day = cache.day
    files, batch, refresh = {}, {}, {}
    weight = 0

    def add(digest, data):
        nonlocal weight
        entry = 512 + ((len(data) + 511) // 512) * 512
        if weight + entry > PACK_BYTES or len(batch) >= 512:
            cache.flush(batch)
            weight = 0
        batch[digest] = data
        weight += entry

    for row in rows:
        name = row["filename"]
        etag, size = current[name]
        require(size == row["size"])
        seen = cache.seen.get(name)
        digest = seen[2] if seen and seen[:2] == [etag, size] else None
        if digest not in cache.index and digest not in batch:
            data = read_image(s3, name, etag, size)
            digest = sha(data)
            cache.seen[name] = [etag, size, digest]
            if digest not in cache.index and digest not in batch:
                add(digest, data)
        if digest in cache.index:
            age = days(day, cache.index[digest])
            if age >= REFRESH:
                refresh[digest] = (age, name, etag, size)
        files["uploads/" + name] = digest

    # Prioritize new content. Refresh older objects with spare capacity before day 29.
    for digest, (_, name, etag, size) in sorted(refresh.items(), key=lambda item: -item[1][0]):
        if not cache.next_slot():
            break
        if weight + size + 1024 > PACK_BYTES or len(batch) >= 512:
            cache.flush(batch)
            weight = 0
            if not cache.next_slot():
                break
        data = read_image(s3, name, etag, size)
        require(sha(data) == digest)
        add(digest, data)
    cache.flush(batch)
    cache.seen = {name: cache.seen[name] for name in current}
    cache.save()

    # Every daily index is self-contained. Never follow yesterday's manifest on restore.
    blobs = {digest: cache.index[digest] for digest in sorted(set(files.values()))}
    packs = [{"key": k, "size": cache.packs[k]["size"], "sha256": cache.packs[k]["sha256"]}
             for k in sorted(set(blobs.values()))]
    for i in range(0, len(packs), 20):
        confirm(packs[i:i+20], day)
    return files, {"version": 1, "day": day, "packs": packs, "blobs": blobs}
