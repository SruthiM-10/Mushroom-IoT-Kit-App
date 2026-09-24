import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (existsSync(".env")) {
  console.log("Existing .env preserved.");
} else {
  writeFileSync(
    ".env",
    readFileSync(".env.example", "utf8").replace(
      "replace-with-a-long-random-secret-before-running",
      randomBytes(48).toString("hex"),
    ),
    { mode: 0o600 },
  );
  console.log(
    "Created local .env with a random JWT secret. Change the default admin password after signing in.",
  );
}
