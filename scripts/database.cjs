const { spawnSync } = require("node:child_process");
const path = require("node:path");
const dir = path.resolve(__dirname, "../backend");
require(path.join(dir, "node_modules/dotenv")).config({
  path: path.join(dir, ".env"),
  quiet: true,
});
const action = process.argv[2] || "test";
const env = { ...process.env };
if (action === "test") {
  if (
    !env.TEST_DATABASE_URL ||
    !new URL(env.TEST_DATABASE_URL).pathname.includes("_test_")
  )
    throw Error("Use a dedicated test database");
  env.DATABASE_URL = env.TEST_DATABASE_URL;
}
if (!["test", "dev", "migrate"].includes(action))
  throw Error("Expected test, dev, or migrate");
if (
  action === "dev" &&
  !["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname)
)
  throw Error("Demo seeding is allowed only on local databases");
const commands =
  action === "test"
    ? [
        ["node_modules/prisma/build/index.js", "migrate", "deploy"],
        [
          "--experimental-vm-modules",
          "node_modules/jest/bin/jest.js",
          "--runInBand",
        ],
        [
          "--experimental-vm-modules",
          "node_modules/jest/bin/jest.js",
          "--config",
          "test/jest-e2e.json",
          "--runInBand",
        ],
      ]
    : [
        ["node_modules/prisma/build/index.js", "migrate", "deploy"],
        ...(action === "dev"
          ? [["node_modules/tsx/dist/cli.mjs", "prisma/seed.ts"]]
          : []),
      ];
for (const args of commands) {
  const r = spawnSync(process.execPath, args, {
    cwd: dir,
    env,
    stdio: "inherit",
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
