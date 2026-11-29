// Usage: node scripts/make-hash.mjs <password>   -> prints the ADMIN_HASH secret value (salted PBKDF2).
import { pbkdf2Sync, randomBytes } from "node:crypto";
const pw = process.argv[2];
if (!pw) { console.error("Usage: node scripts/make-hash.mjs <password>"); process.exit(1); }
const salt = randomBytes(16), it = 100000; // 100000 is the most Workers allows
console.log([it, salt.toString("base64"), pbkdf2Sync(pw, salt, it, 32, "sha256").toString("base64")].join(":"));
