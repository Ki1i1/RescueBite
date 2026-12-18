// Prepare configuration without reading another project or exposing secrets.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const target = path.join(root, "backend/.env");
if (!fs.existsSync(target))
  fs.writeFileSync(
    target,
    fs
      .readFileSync(path.join(root, "backend/.env.example"), "utf8")
      .replace(
        "REPLACE_WITH_RANDOM_SECRET_AT_LEAST_32_CHARACTERS",
        crypto.randomBytes(48).toString("hex"),
      ),
  );
for (const dir of ["seller-web", "mobile-web"]) {
  const file = path.join(root, dir, ".env.local");
  if (!fs.existsSync(file))
    fs.copyFileSync(path.join(root, dir, ".env.example"), file);
}
console.log(
  "Configuration prepared. Set local PostgreSQL credentials in backend/.env and create the two databases before npm run db:setup.",
);
