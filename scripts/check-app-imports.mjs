import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const appFilePath = path.join(projectRoot, "src", "App.tsx");

const source = readFileSync(appFilePath, "utf8");
const pageImportRegex = /from\s+["'](\.\/pages\/[^"']+)["']|import\(["'](\.\/pages\/[^"']+)["']\)/g;
const referencedImports = new Set();

for (const match of source.matchAll(pageImportRegex)) {
  const importPath = match[1] || match[2];
  if (importPath) referencedImports.add(importPath);
}

const missingImports = [...referencedImports].filter((importPath) => !resolveImport(importPath));

if (missingImports.length > 0) {
  console.error("❌ Imports de páginas ausentes em src/App.tsx:");
  for (const importPath of missingImports) {
    console.error(` - ${importPath}`);
  }
  process.exit(1);
}

console.log(`✅ ${referencedImports.size} imports de páginas validados em src/App.tsx.`);

function resolveImport(relativeImportPath) {
  const absoluteBasePath = path.resolve(path.dirname(appFilePath), relativeImportPath);
  const candidatePaths = [
    `${absoluteBasePath}.ts`,
    `${absoluteBasePath}.tsx`,
    `${absoluteBasePath}.js`,
    `${absoluteBasePath}.jsx`,
    path.join(absoluteBasePath, "index.ts"),
    path.join(absoluteBasePath, "index.tsx"),
    path.join(absoluteBasePath, "index.js"),
    path.join(absoluteBasePath, "index.jsx"),
  ];

  return candidatePaths.find((candidatePath) => existsSync(candidatePath));
}