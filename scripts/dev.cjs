const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:net");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const host = "127.0.0.1";
const services = [
  { dir: "backend", name: "API", port: 3100, args: ["dist/main.js"] },
  { dir: "seller-web", name: "Portal", port: 5175 },
  { dir: "mobile-web", name: "Mahasiswa", port: 5174 },
];
const children = [];
let closing = false;

function available(port) {
  return new Promise((resolve, reject) => {
    const socket = createServer();
    socket.once("error", (error) => {
      if (error.code === "EADDRINUSE" || error.code === "EACCES") resolve(false);
      else reject(error);
    });
    socket.listen({ host, port, exclusive: true }, () => {
      socket.close((error) => (error ? reject(error) : resolve(true)));
    });
  });
}

async function isRescueBite(service) {
  try {
    const backend = service.dir === "backend";
    const url = `http://${host}:${service.port}${backend ? "/docs-json" : "/"}`;
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(1800) });
    if (!response.ok) return false;
    if (backend) return (await response.json()).info?.title === "RescueBite API";

    const index = readFileSync(path.join(root, service.dir, "index.html"), "utf8");
    const title = index.match(/<title>[^<]+<\/title>/i)?.[0];
    return Boolean(title && (await response.text()).includes(title));
  } catch {
    return false;
  }
}

function showLinks() {
  console.log(`Penjual   http://${host}:5175/?role=seller`);
  console.log(`Admin     http://${host}:5175/?role=admin`);
  console.log(`Mahasiswa http://${host}:5174/`);
  console.log(`API       http://${host}:3100/docs`);
}

function stop(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
  process.exitCode = code;
}

async function start() {
  const free = await Promise.all(services.map(({ port }) => available(port)));
  if (closing) return;

  const occupied = services.filter((_, index) => !free[index]);
  if (occupied.length) {
    if (occupied.length === services.length && (await Promise.all(services.map(isRescueBite))).every(Boolean)) {
      console.log("RescueBite sudah berjalan. Buka salah satu alamat berikut.");
      showLinks();
      return;
    }

    console.error(`Port tidak tersedia: ${occupied.map(({ name, port }) => `${name} (${port})`).join(", ")}.`);
    console.error("Hentikan server lama di terminal asal dengan Ctrl+C, atau bebaskan port yang dipakai aplikasi lain, lalu ulangi npm run dev.");
    process.exitCode = 1;
    return;
  }

  showLinks();
  for (const { dir, port, args } of services) {
    const child = spawn(process.execPath, args ?? ["node_modules/vite/bin/vite.js", "--port", String(port), "--strictPort"], {
      cwd: path.join(root, dir),
      stdio: "inherit",
      windowsHide: true,
    });
    children.push(child);
    child.once("error", (error) => {
      if (closing) return;
      console.error(`${dir} tidak bisa dijalankan: ${error.message}`);
      stop(1);
    });
    child.once("exit", (code) => {
      if (closing) return;
      console.error(`${dir} berhenti (${code ?? "sinyal"}).`);
      stop(code || 1);
    });
  }
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
start().catch((error) => {
  console.error(`Gagal memeriksa port RescueBite: ${error.message}`);
  stop(1);
});
