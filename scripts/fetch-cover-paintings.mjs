import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const rawDir = path.join(root, "covers", "raw");
const outDir = path.join(root, "covers", "paintings");
fs.mkdirSync(rawDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const UA = { "User-Agent": "JollimoCovers/1.0 (book-club cover art)", Accept: "application/json" };
const terms = [
  "landscape", "portrait", "still life", "flowers", "seascape", "forest",
  "mountain", "river", "garden", "interior", "city", "mythology", "clouds",
  "night", "spring", "summer", "autumn", "winter", "woman", "man", "child",
  "horse", "ship", "bridge", "field", "valley", "coast", "woods",
];
const works = new Map();
for (const term of terms) {
  for (const skip of [0, 100]) {
    const url = `https://openaccess-api.clevelandart.org/api/artworks/?cc0=1&has_image=1&limit=100&skip=${skip}&q=${encodeURIComponent(term)}`;
    try {
      const response = await fetch(url, { headers: UA });
      if (!response.ok) continue;
      const body = await response.json();
      for (const object of body.data || []) {
        if (object.type !== "Painting") continue;
        if (!object.images?.web?.url) continue;
        if (!works.has(object.id)) works.set(object.id, object);
      }
    } catch (error) {
      console.log("search failed", term, error.message);
    }
    if (works.size >= 160) break;
  }
  console.log("paintings", works.size);
  if (works.size >= 160) break;
}
if (works.size < 130) {
  console.error("Not enough paintings", works.size);
  process.exit(1);
}

const chosen = [...works.values()].slice(0, 140);
const metadata = [];
for (let i = 0; i < chosen.length; i += 6) {
  await Promise.all(chosen.slice(i, i + 6).map(async (object) => {
    const file = `${object.id}.jpg`;
    const raw = path.join(rawDir, `${object.id}.raw.jpg`);
    const out = path.join(outDir, file);
    try {
      const response = await fetch(object.images.web.url, { headers: { "User-Agent": "JollimoCovers/1.0" } });
      if (!response.ok) return;
      fs.writeFileSync(raw, Buffer.from(await response.arrayBuffer()));
      const py = spawnSync(process.env.PYTHON || "python", ["-c", [
        "from PIL import Image",
        "import sys",
        "im=Image.open(sys.argv[1]).convert('RGB')",
        "im.thumbnail((440,640))",
        "im.save(sys.argv[2],'JPEG',quality=82,optimize=True)",
      ].join("\n"), raw, out], { stdio: "pipe" });
      if (py.status !== 0) { console.log("resize failed", object.id, py.stderr?.toString().slice(0, 120)); return; }
      fs.unlinkSync(raw);
      if (!fs.existsSync(out)) return;
      const creators = (object.creators || []).filter((creator) => creator.role === "artist").map((creator) => creator.description).filter(Boolean);
      metadata.push({
        file: `/covers/paintings/${file}`,
        title: object.title || "Untitled",
        artist: creators.join("; ") || "Unknown artist",
        date: object.creation_date || "",
        museum: "The Cleveland Museum of Art",
        url: object.url || "",
        license: "CC0",
      });
    } catch (error) {
      console.log("download failed", object.id, error.message);
    }
  }));
  console.log("downloaded", metadata.length);
}
metadata.sort((a, b) => a.file.localeCompare(b.file));
fs.writeFileSync(path.join(root, "covers", "paintings.json"), JSON.stringify(metadata, null, 2));
fs.rmSync(rawDir, { recursive: true, force: true });
console.log("wrote", metadata.length, "paintings");
