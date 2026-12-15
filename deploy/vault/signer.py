"""Create a fresh upload signing key once on a trusted host. Emits only SPKI."""
import base64
import os
from pathlib import Path
from cryptography.hazmat.primitives import serialization as formats
from cryptography.hazmat.primitives.asymmetric import ec

os.umask(0o077)
key = Path("/etc/actify-vault/upload.pem")
key.parent.mkdir(mode=0o700, exist_ok=True)
if not key.exists():
    signing = ec.generate_private_key(ec.SECP256R1())
    with key.open("xb") as out:
        out.write(signing.private_bytes(formats.Encoding.PEM, formats.PrivateFormat.PKCS8, formats.NoEncryption()))
signing = formats.load_pem_private_key(key.read_bytes(), password=None)
spki = signing.public_key().public_bytes(formats.Encoding.DER, formats.PublicFormat.SubjectPublicKeyInfo)
print(base64.b64encode(spki).decode("ascii"))
