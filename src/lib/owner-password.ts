import { randomBytes, scrypt as derive, timingSafeEqual } from "node:crypto";

function hash(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    derive(
      password,
      Buffer.from(salt, "hex"),
      64,
      {
        N: 32768,
        r: 8,
        p: 3,
        maxmem: 64 * 1024 * 1024,
      },
      (err, result) => (err ? reject(err) : resolve(result)),
    ),
  );
}

export async function ownerPassword(password: string) {
  if (password.length < 12 || password.length > 256)
    throw new Error("Invalid password length");
  const salt = randomBytes(16).toString("hex");
  return ["s1", salt, (await hash(password, salt)).toString("hex")].join("$");
}

export async function verifyOwnerPassword(encoded: string, password: string) {
  if (!/^s1\$[0-9a-f]{32}\$[0-9a-f]{128}$/.test(encoded)) return false;
  const [, salt, expected] = encoded.split("$");
  return timingSafeEqual(
    await hash(password, salt),
    Buffer.from(expected, "hex"),
  );
}
