import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";

const src = "node_modules/@fortawesome/fontawesome-free";
const dest = "public/assets/fa";

if (!existsSync(src)) {
  console.log("Font Awesome not installed, skipping cache-assets.");
  process.exit(0);
}

function ensure(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

ensure(resolve(dest, "css"));
cpSync(resolve(src, "css/all.min.css"), resolve(dest, "css/all.min.css"));

ensure(resolve(dest, "webfonts"));
["fa-brands-400.woff2", "fa-solid-900.woff2"].forEach((file) => {
  cpSync(resolve(src, "webfonts", file), resolve(dest, "webfonts", file));
});

console.log("Font Awesome assets cached to public/assets/fa/");
