// Serves the exported files the way GitHub Pages does: under the name of the repository, with
// folders as pages and 404.html for the rest.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const [port, base] = process.argv.slice(2);
const root = path.join(import.meta.dirname, "../../out");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  let file = path.join(root, decodeURIComponent(pathname.slice(base.length)));
  const inside = pathname.startsWith(`${base}/`) && (file === root || file.startsWith(root + path.sep));
  if (file.endsWith(path.sep)) file = path.join(file, "index.html");
  let status = 200;
  let body = inside ? await readFile(file).catch(() => null) : null;
  if (body === null) {
    status = 404;
    file = path.join(root, "404.html");
    body = await readFile(file);
  }
  response.writeHead(status, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
  response.end(body);
}).listen(Number(port), "127.0.0.1");
