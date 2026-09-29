const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Run once before the test server starts. Playwright evaluates its config in
// workers too; unlinking here prevents a worker from deleting an open DB.
const database = path.join(os.tmpdir(), "layaida-e2e.db");
for (const file of [database, `${database}-wal`, `${database}-shm`]) {
  fs.rmSync(file, { force: true });
}
