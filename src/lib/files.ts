import { mode } from "@/lib/store";
import { appUrl } from "@/lib/mail";

// Where a file goes. Supabase Storage in Singapore when the site runs for real. A folder on your own machine otherwise.
// Returns the public URL to put in the event.

const BUCKET = "headers";

export async function putFile(name: string, bytes: Buffer, contentType: string): Promise<string> {
  if (mode() === "local") {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.join(process.cwd(), ".data", "uploads");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), bytes);
    return `${appUrl()}/u/${name}`;
  }
  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed");
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await sb.storage.from(BUCKET).upload(name, bytes, { contentType, upsert: true });
  if (error) throw new Error(`storage: ${error.message}. Is there a public bucket called ${BUCKET}?`);
  return sb.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
}

// A phone photo is big. Shrink it to a header, sideways, and make it a jpeg.
export async function shrinkToHeader(bytes: Buffer): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  return sharp(bytes).rotate().resize({ width: 1800, height: 900, fit: "cover", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}
