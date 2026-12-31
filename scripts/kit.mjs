// Packs the kit people install: npm run kit. It lands in dist/.
// Only files named here go in, so tests, prototypes, the spec and git history stay out.
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const dist = join(root, "dist");
const kit = join(dist, "Dayline Kit");
const app = join(kit, "app");

const parts = ["app", "components", "lib", "public", "sync", "scripts/next.mjs", "next.config.ts", "postcss.config.mjs", "proxy.ts", "tsconfig.json", "package.json", "package-lock.json", "README.md"];
rmSync(kit, { recursive: true, force: true });
mkdirSync(app, { recursive: true });

// Only what git knows about, so nothing private that happens to lie around can slip in.
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...parts], { cwd: root, encoding: "utf8" }).trim().split("\n");
for (const part of parts) if (!files.some((f) => f === part || f.startsWith(`${part}/`))) throw new Error(`${part} is missing.`);
for (const f of files) if (existsSync(join(root, f))) cpSync(join(root, f), join(app, f), { recursive: true });

// Without the tools that only tests need.
const pkg = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
for (const name of ["@playwright/test", "@axe-core/playwright"]) delete pkg.devDependencies[name];
for (const name of ["test", "test:sync", "kit"]) delete pkg.scripts[name];
writeFileSync(join(app, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
execFileSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: app, stdio: "ignore" });

const readme = readFileSync(join(app, "README.md"), "utf8").replace(/\n## For developers[\s\S]*$/, "\n").replace(" [How each one is connected](docs/assistant.md).", "");
if (/docs\/|SPEC\.md/.test(readme)) throw new Error("The README points at a file that is not in the kit.");
writeFileSync(join(app, "README.md"), readme);

for (const f of ["install.sh", "uninstall.sh", "Install Dayline.command", "AGENTS.md", "CLAUDE.md"]) cpSync(join(root, "kit", f), join(kit, f));
for (const f of ["install.sh", "uninstall.sh", "Install Dayline.command"]) chmodSync(join(kit, f), 0o755);

// Who made the other parts, and under which licence. npm downloads them; the kit does not carry them.
const locked = JSON.parse(readFileSync(join(app, "package-lock.json"), "utf8")).packages;
const direct = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort();
const licence = (n) => {
  const said = locked[`node_modules/${n}`]?.license ?? JSON.parse(readFileSync(join(root, "node_modules", n, "package.json"), "utf8")).license ?? "";
  return /see license|^$/i.test(said) ? "its own licence, in its folder" : said;
};
writeFileSync(join(kit, "CREDITS.txt"), `Dayline ${version} is built with work by others.

IN THIS KIT
  Inter and Inter Tight, typefaces. SIL Open Font License 1.1, in app/app/fonts.
  The night landscape on Today was drawn for Dayline by a short program.

DOWNLOADED FROM NPM WHEN YOU INSTALL
Each part comes with its full licence, in Dayline/node_modules. These in turn use others.
${direct.map((n) => `  ${n.padEnd(28)} ${licence(n)}`).join("\n")}

  @garmin/fitsdk reads Garmin and COROS routes. By installing it you accept Garmin's licence for it.

MAPS
  OpenFreeMap, https://openfreemap.org
  (c) OpenMapTiles, https://openmaptiles.org
  Data from OpenStreetMap, https://www.openstreetmap.org/copyright
`);

// The guide is one file: its pictures and fonts are put inside it.
const inline = (path, type) => `data:${type};base64,${readFileSync(join(root, path)).toString("base64")}`;
const guide = readFileSync(join(root, "kit", "guide.html"), "utf8")
  .replaceAll("{{version}}", version)
  .replace(/images\/([\w-]+\.webp)/g, (_, f) => inline(`kit/images/${f}`, "image/webp"))
  .replace(/fonts\/([\w-]+\.woff2)/g, (_, f) => inline(`app/fonts/${f}`, "font/woff2"));
writeFileSync(join(kit, "START HERE.html"), guide);

const zip = `dayline-kit-${version}.zip`;
rmSync(join(dist, zip), { force: true });
execFileSync("zip", ["-qr", "-X", zip, "Dayline Kit"], { cwd: dist });
console.log(`dist/${zip}`);
