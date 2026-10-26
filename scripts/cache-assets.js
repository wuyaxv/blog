import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";

function ensure(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

const src = "node_modules/@fortawesome/fontawesome-free";
const dest = "public/assets/fa";

if (existsSync(src)) {
  ensure(resolve(dest, "css"));
  cpSync(resolve(src, "css/all.min.css"), resolve(dest, "css/all.min.css"));

  ensure(resolve(dest, "webfonts"));
  ["fa-brands-400.woff2", "fa-solid-900.woff2"].forEach((file) => {
    cpSync(resolve(src, "webfonts", file), resolve(dest, "webfonts", file));
  });

  console.log("Font Awesome assets cached to public/assets/fa/");
} else {
  console.log("Font Awesome not installed, skipping.");
}

// pseudocode.js (```algorithm fences) is served as a classic script: the
// library assigns to an undeclared variable, which throws in ESM strict mode
// but works in sloppy mode. The minified file is COMMITTED to the repo under
// public/assets/pseudo/ so deployments never miss it; this step merely
// refreshes it from the installed package (run again after upgrades).
const pseudoSrc = "node_modules/pseudocode/build/pseudocode.min.js";
const pseudoDest = "public/assets/pseudo";

if (existsSync(pseudoSrc)) {
  ensure(resolve(pseudoDest));
  cpSync(resolve(pseudoSrc), resolve(pseudoDest, "pseudocode.min.js"));
  console.log("pseudocode.js cached to public/assets/pseudo/");
} else {
  console.log("pseudocode not installed, skipping.");
}
