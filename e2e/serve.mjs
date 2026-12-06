import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

// Serves app/ for the Playwright tests. Pass a folder (relative to the repository)
// and a port to serve something else, e.g. `node e2e/serve.mjs docs 4180` for the website.
const [folder = "app", portArgument] = process.argv.slice(2);
const repository = fileURLToPath(new URL("../", import.meta.url));
// the trailing separator stops the containment check below matching a sibling such as app-old/
const root = path.resolve(repository, folder) + path.sep;
const port = Number(portArgument || process.env.PORT || 4173);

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
    ".csv": "text/csv; charset=utf-8",
};

const server = http.createServer((request, response) => {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
        // malformed percent-encoding such as /%E0
        response.writeHead(400).end();
        return;
    }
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
});

server.on("error", (error) => {
    console.error(`Could not serve on port ${port}: ${error.message}`);
    process.exit(1);
});

// tools/site-screenshots.mjs waits for this line to know this server, not another one, is listening
server.listen(port, "127.0.0.1", () => {
    console.log(`Serving ${path.relative(repository, root) || "."} at http://127.0.0.1:${port}/`);
});
