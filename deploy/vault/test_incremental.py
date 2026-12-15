"""Offline fixtures. No production database, signing key, R2 account or recovery identity used."""
import datetime as dt
import io
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile
import unittest
from unittest.mock import patch

import backup
import incremental as inc
import verify
from test_backup import ENV, IMAGE


def name(i):
    return f"11111111-2222-3333-4444-{i:012d}.png"


class Media:
    def __init__(self):
        self.objects = {}
        self.reads = 0

    def rows(self):
        return [dict(filename=name(i), size=len(data), storage="r2", mime="image/png",
                     url="https://img.actify.cc/media/" + name(i)) for i, data in self.objects.items()]

    def get_paginator(self, operation):
        assert operation == "list_objects_v2"
        return self

    def paginate(self, Bucket, Prefix):
        assert Bucket == "blog" and Prefix == "media/"
        for i, data in self.objects.items():  # one object per page to exercise pagination
            yield {"Contents": [dict(Key=Prefix+name(i), Size=len(data), ETag=inc.sha(data))]}

    def get_object(self, Bucket, Key, IfMatch):
        assert Bucket == "blog"
        self.reads += 1
        data = self.objects[int(Key[-16:-4])]
        assert inc.sha(data) == IfMatch
        return {"Body": io.BytesIO(data), "ETag": IfMatch, "ContentLength": len(data)}


class TestIncremental(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.cloud = self.root / "offline"
        self.cloud.mkdir()
        self.media = Media()
        self.writes = 0
        self.encrypt = lambda data: data
        self.pin = "test"
        self.lost = False

    def put(self, cipher, day, slot):
        key = f"media/{day}/{slot}.age"
        file = self.cloud / key
        file.parent.mkdir(parents=True, exist_ok=True)
        if file.exists():
            self.assertTrue(file.read_bytes() == cipher)
        else:
            file.write_bytes(cipher)
            self.writes += 1
        if self.lost:
            self.lost = False
            raise TimeoutError()
        return dict(key=key, size=len(cipher), sha256=inc.sha(cipher))

    def confirm(self, refs, day):
        self.assertTrue(1 <= len(refs) <= 20)
        for item in refs:
            data = (self.cloud/item["key"]).read_bytes()
            if inc.sha(data) != item["sha256"] or len(data) != item["size"]:
                raise ValueError()
            self.assertTrue(0 <= inc.days(day,item["key"]) <= inc.MAX_AGE)

    def snapshot(self, n, rows=None):
        day = (dt.date(2026,12,1) + dt.timedelta(days=n)).isoformat()
        rows = self.media.rows() if rows is None else rows
        cache = inc.Catalog(self.root,day,self.pin,self.encrypt,self.put)
        hashes, index = inc.snapshot(self.media,rows,cache,self.confirm)
        files = {"actify.dump":b"PGDMP-synthetic","media.json":backup.encode(rows)}
        archive = backup.pack(files, {"media":len(rows)}, ENV, "a"*40,
                              day+"T01:15:00+00:00", b"code", hashes, index)
        return archive, index

    def test_update_duplicate_deletion_and_independent_restore(self):
        self.media.objects = {1:IMAGE,2:IMAGE,3:b"v1"}
        old, refs = self.snapshot(0)
        self.assertEqual((self.writes,len(refs["blobs"])),(1,2))
        reads = self.media.reads
        self.snapshot(1)
        self.assertEqual((self.writes,self.media.reads),(1,reads))
        del self.media.objects[1]
        self.media.objects[3] = b"v2"
        new, refs = self.snapshot(2)
        self.assertEqual((self.writes,self.media.reads),(2,reads+1))
        self.assertEqual(len(refs["packs"]),2)
        (self.root/"catalog.json").unlink()
        for n, archive in enumerate([old,new]):
            target = self.root / str(n)
            verify.unpack(io.BytesIO(archive),target,lambda r: (self.cloud/r["key"]).read_bytes())
            self.assertEqual((target/"uploads"/name(1)).exists(),n == 0)
            self.assertEqual((target/"uploads"/name(2)).read_bytes(),IMAGE)
            self.assertEqual((target/"uploads"/name(3)).read_bytes(),[b"v1",b"v2"][n])

    def test_partial_upload_lost_ack_and_missing_pack(self):
        self.media.objects = {1:IMAGE}
        self.lost = True
        with self.assertRaises(TimeoutError):
            self.snapshot(0)
        archive, index = self.snapshot(0)
        self.assertEqual(self.writes,1)
        path = self.cloud/index["packs"][0]["key"]
        path.write_bytes(b"bad")
        with self.assertRaises(ValueError):
            self.snapshot(1)
        path.unlink()
        with self.assertRaises(FileNotFoundError):
            self.snapshot(1)
        with self.assertRaises(FileNotFoundError):
            verify.unpack(io.BytesIO(archive),self.root/"fail",lambda r: (self.cloud/r["key"]).read_bytes())
        self.assertFalse((self.root/"fail"/"manifest.json").exists())
        with self.assertRaises(ValueError):
            self.snapshot(1, [dict(self.media.rows()[0],size=1)])

    def test_rolling_retention_and_key_rotation(self):
        self.media.objects = {1:IMAGE}
        for n in range(141):
            _, index = self.snapshot(n)
            self.assertEqual(len(index["packs"]),1)
            age = inc.days(index["day"],index["packs"][0]["key"])
            self.assertLessEqual(age,28)
            self.assertGreaterEqual(65-age-1,35)
            self.assertGreaterEqual(120-age-1,90)
        self.assertEqual(self.writes,6)
        self.pin="rotated"
        self.snapshot(141)
        self.assertEqual(self.writes,7)
        self.snapshot(175)
        self.assertEqual(self.writes,8)

    def test_day_limit_never_publishes_partial_index_and_resumes(self):
        self.media.objects = {1:b"One",2:b"Two",3:b"THREE"}
        with patch.object(inc,"PACK_BYTES",1024),patch.object(inc,"SLOTS",2):
            with self.assertRaises(inc.DailyLimit):
                self.snapshot(0)
            self.assertEqual(self.writes,2)
            _,index=self.snapshot(1)
            self.assertEqual(len(index["blobs"]),3)
            self.assertEqual(self.writes,3)

    def test_expired_and_unauthorized_references(self):
        self.media.objects={1:IMAGE}
        _,index=self.snapshot(0)
        hashes={"x":inc.sha(IMAGE)}
        for bad in ["../wrong", "media/2026-10-01/1.age", "media/2026-12-02/1.age", "media/2026-12-01/8.age"]:
            index["packs"][0]["key"]=bad
            index["blobs"][inc.sha(IMAGE)]=bad
            with self.assertRaises(ValueError):
                verify.check_index(index,index["day"],hashes)

    @unittest.skipUnless(shutil.which("age-keygen") and shutil.which("age"),"requires age")
    def test_48_mib_encrypted_restore_and_increment(self):
        identity=sp.run(["age-keygen"],stdout=sp.PIPE,stderr=sp.PIPE,check=True).stdout
        public=sp.run(["age-keygen","-y"],input=identity,stdout=sp.PIPE,check=True).stdout.decode().strip()
        self.encrypt=lambda data:sp.run(["age","-a","-r",public],input=data,stdout=sp.PIPE,check=True).stdout
        self.media.objects={i:os.urandom(8*inc.MIB) for i in range(6)}
        _,first=self.snapshot(0)
        self.assertEqual(self.writes,3)
        self.assertTrue(all(p["size"]<=32*inc.MIB for p in first["packs"]))
        self.snapshot(1)
        self.assertEqual((self.writes,self.media.reads),(3,6))
        self.media.objects[6]=os.urandom(inc.MIB)
        archive,index=self.snapshot(2)
        self.assertEqual((self.writes,self.media.reads),(4,7))
        daily=self.cloud/(index["day"]+".age")
        daily.write_bytes(self.encrypt(archive))
        cmd=[sys.executable,"-B",verify.__file__,"--identity","-","--daily",str(daily)]
        plan=json.loads(sp.run(cmd+["--list"],input=identity,stdout=sp.PIPE,check=True).stdout)
        self.assertEqual(plan,index["packs"])
        (self.root/"catalog.json").unlink()
        out=self.root/"restored"
        sp.run(cmd+[str(out)],input=identity,check=True)
        for i,body in self.media.objects.items():
            self.assertTrue((out/"uploads"/name(i)).read_bytes() == body)
        original=sum(p["size"] for p in first["packs"])
        extra=sum(p["size"] for p in plan)-original
        print("48 MiB, unchanged, +1 MiB, 49 MiB restored. Media ciphertext bytes:",original,0,extra)
        path=self.cloud/plan[0]["key"]
        with path.open("r+b") as f:
            f.seek(200)
            f.write(b"!")
        trial=self.root/"corrupt"
        self.assertNotEqual(sp.run(cmd+[str(trial)],input=identity,stderr=sp.PIPE).returncode,0)
        self.assertFalse((trial/"manifest.json").exists())


if __name__ == "__main__":
    unittest.main()
