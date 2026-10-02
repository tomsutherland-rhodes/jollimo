import { NextResponse, type NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

// Serves an uploaded file on your own machine. Supabase serves them itself when the site runs for real.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) return new NextResponse("No", { status: 400 });
  try {
    const bytes = await fs.readFile(path.join(process.cwd(), ".data", "uploads", name));
    const type = name.endsWith(".png") ? "image/png" : "image/jpeg";
    return new NextResponse(new Uint8Array(bytes), { headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" } });
  } catch {
    return new NextResponse("Not here", { status: 404 });
  }
}
