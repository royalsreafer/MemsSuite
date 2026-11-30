import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../app/", import.meta.url));
const port = Number(process.env.PORT || 4173);

const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".woff2": "font/woff2",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
};

http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.join(root, pathname.endsWith("/") ? `${pathname}index.html` : pathname);

    if (!file.startsWith(root)) {
        response.writeHead(403).end();
        return;
    }

    fs.readFile(file, (error, content) => {
        if (error) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, {"Content-Type": mimeTypes[path.extname(file)] || "application/octet-stream"});
        response.end(content);
    });
}).listen(port, "127.0.0.1");
