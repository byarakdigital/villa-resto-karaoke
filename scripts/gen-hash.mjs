import { randomBytes, pbkdf2Sync } from "node:crypto";

export function hashPassword(password, iterations = 150000) {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  return `pbkdf2$${iterations}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

const users = [
  ["owner", "owner123"],
  ["fo", "fo123"],
  ["cafe", "cafe123"],
];

for (const [user, pass] of users) {
  console.log(`${user}\t${hashPassword(pass)}`);
}
