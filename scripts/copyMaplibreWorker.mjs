// MapLibre GL JS の Worker を public/maplibre/ にコピーする
// Turbopack は MapLibre v6 が import.meta.url から求める Worker の URL を正しく解決できないため、元のファイル名のまま配信する
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const destination = join(root, "public", "maplibre");
const file = "maplibre-gl-worker.mjs";

mkdirSync(destination, { recursive: true });
copyFileSync(join(root, "node_modules", "maplibre-gl", "dist", file), join(destination, file));
console.log(`Copied ${file} to public/maplibre`);
