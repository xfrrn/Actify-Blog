import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";

// The simulator has no write endpoint and never loads the site's environment or database.
const root = new URL("../", import.meta.url);
const files = new Map([
  ["/", "world-lab/index.html"],
  ...[
    "ui.mjs",
    "lab.css",
    "samples.mjs",
    "map.mjs",
    "art.mjs",
    "storage.mjs",
    "player.mjs",
    "stage.mjs",
    "keepsakes.mjs",
    "player.css",
  ].map((f) => ["/" + f, "world-lab/" + f]),
  ...[
    "engine.ts",
    "navigation.ts",
    "encounters.ts",
    "story.ts",
    "voyages.ts",
    "followups.ts",
    "progress.ts",
    "language.ts",
  ].map((f) => ["/src/lib/world/" + f, "src/lib/world/" + f]),
  ["/fire.svg", "public/lake-symbols.svg"],
]);
const iconNames =
  "Plus Play Pause X Check ChevronDown ChevronRight ChevronLeft Sun Moon Search Undo2 Download Upload FolderOpen NotebookText Map MapPin Maximize Minimize Compass Minus Pencil Anchor RotateCcw ArrowRight Sparkles BookOpen Waves Settings2 Feather Box Ship ScrollText Wind Archive Globe2 Eye TriangleAlert MoveDiagonal Crosshair Telescope Route Dices History Palette Library Leaf Star Mountain Snowflake CloudRain CircleHelp ArrowLeft ArrowUpRight ClipboardList Clock3 FilePenLine Info Lamp Flame Trees Navigation Radio SquarePen".split(
    " ",
  );
const sprite =
  '<svg xmlns="http://www.w3.org/2000/svg">' +
  iconNames
    .map((name) => {
      if (!icons[name]) throw Error("Unknown icon " + name);
      const body = renderToStaticMarkup(createElement(icons[name]))
        .replace(/^<svg[^>]*>/, "")
        .replace(/<\/svg>$/, "");
      return '<symbol id="' + name + '" viewBox="0 0 24 24">' + body + "</symbol>";
    })
    .join("") +
  "</svg>";

export async function serve(port = 3226) {
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const uri = req.url.split("?")[0];
    if (
      !["GET", "HEAD"].includes(req.method) ||
      !["127.0.0.1", "localhost"].includes(req.headers.host?.split(":")[0]) ||
      !(files.has(uri) || uri === "/icons.svg")
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    try {
      let bytes = uri === "/icons.svg" ? sprite : await readFile(new URL(files.get(uri), root), "utf8");
      if (uri.endsWith(".ts")) bytes = stripTypeScriptTypes(bytes);
      const mime =
        uri === "/"
          ? "text/html"
          : uri.endsWith("css")
            ? "text/css"
            : uri.endsWith("svg")
              ? "image/svg+xml"
              : "text/javascript";
      res.writeHead(200, { "Content-Type": mime + "; charset=utf-8" });
      res.end(bytes);
    } catch (e) {
      console.error(e.message);
      res.writeHead(500);
      res.end();
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await serve(Number(process.argv[2] || 3226));
  console.log("Actify 世界生成实验室  http://127.0.0.1:" + app.address().port + "/");
}
