"""Synthetic-only backup tests. No Docker, R2 or real credentials required."""
import base64
import io
import gzip
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import backup
import incremental
import verify

IMAGE = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMwFnIBAAEFAIpDbsU6AAAAAElFTkSuQmCC")
NAME = "0d907f1e-ff37-4dff-84b3-f339a1eecba3.png"
ROW = dict(filename=NAME, size=len(IMAGE), mime="image/png", storage="r2", url="https://img.actify.cc/media/" + NAME)
ENV = dict(SITE_ORIGIN="https://actify.cc", ADMIN_PASSWORD="omit", R2_ENDPOINT="https://example.invalid",
           R2_ACCESS_KEY_ID="omit", R2_SECRET_ACCESS_KEY="omit", SMTP_URL="omit", DATABASE_URL="omit",
           LAKE_AI_MASTER_KEY="saved-only-within-ciphertext")


def build():
    entries = {"actify.dump": b"PGDMP-synthetic", "media.json": backup.encode([ROW])}
    entries["uploads/" + NAME] = IMAGE
    return backup.pack(entries, {"media":1}, ENV, "a"*40, "2026-12-15T01:15:00+00:00", b"synthetic-source")


class BackupTests(unittest.TestCase):
    def test_media_and_allowlist(self):
        source = build()
        files, meta = verify.verify(io.BytesIO(source))
        self.assertEqual(files["uploads/" + NAME], IMAGE)
        self.assertEqual(set(meta["config"]), {"SITE_ORIGIN", "LAKE_AI_MASTER_KEY"})
        self.assertEqual(json.loads(files["manifest.json"])["version"], 2)
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "new"
            verify.unpack(io.BytesIO(source), out)
            self.assertEqual((out / "uploads" / NAME).read_bytes(), IMAGE)
            with self.assertRaises(FileExistsError):
                verify.unpack(io.BytesIO(source), out)

    def test_reject_truncated_object_and_changed_path(self):
        with patch.object(backup.boto3, "client") as client:
            client.return_value.get_object.return_value = {"ETag":"tag", "ContentLength": len(IMAGE), "Body": io.BytesIO(IMAGE[:-1])}
            with self.assertRaises(ValueError):
                incremental.read_image(client.return_value, NAME, "tag", len(IMAGE))
            for row in [dict(ROW, filename="../" + NAME), dict(ROW, url="https://example.invalid/"), dict(ROW,storage="local")]:
                with self.assertRaises(ValueError):
                    incremental.inventory(client.return_value, [row])
            self.assertEqual(client.return_value.get_object.call_count, 1)

    def test_checksum_and_paths(self):
        raw = gzip.decompress(build())
        for old, new in [(IMAGE, b"!"*len(IMAGE)), (b"PGDMP-synthetic",b"PGDMP-different"), (b"synthetic-source",b"a"*16)]:
            self.assertIn(old, raw)
            with self.assertRaises(ValueError):
                verify.verify(io.BytesIO(gzip.compress(raw.replace(old,new))))
        for name, kind in [("../manifest.json",tarfile.REGTYPE),("manifest.json",tarfile.SYMTYPE),("media.json",tarfile.REGTYPE)]:
            buf = io.BytesIO()
            with tarfile.open(fileobj=buf, mode="w:gz") as tar:
                with tarfile.open(fileobj=io.BytesIO(raw)) as src:
                    for x in src:
                        tar.addfile(x, src.extractfile(x))
                extra=tarfile.TarInfo(name)
                extra.type=kind
                tar.addfile(extra)
            with self.assertRaises(ValueError):
                verify.verify(io.BytesIO(buf.getvalue()))

    def test_lost_receipt_reuses_ciphertext(self):
        with tempfile.TemporaryDirectory() as state, patch.object(backup,"STATE",Path(state)), \
             patch.object(backup,"build",return_value=b"-----BEGIN AGE ENCRYPTED FILE-----test") as snapshot, \
             patch.object(backup,"upload") as upload:
            key = "daily/" + backup.utc().date().isoformat() + ".age"
            upload.side_effect = [TimeoutError(),{"key":key, "size":38}]
            with self.assertRaises(TimeoutError):
                backup.main()
            backup.main()
            backup.main()
            self.assertEqual(upload.call_count,2)
            self.assertEqual(upload.call_args_list[0],upload.call_args_list[1])
            self.assertEqual(snapshot.call_count,1)
            self.assertFalse(list(Path(state).glob("*.age")))


if __name__ == "__main__":
    unittest.main()
