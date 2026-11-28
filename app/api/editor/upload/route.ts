import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const CATEGORY_DIR: Record<string, string> = {
  "3D": "blender",
  Photography: "photo",
  Scratch: "scratch",
  Web: "web",
};

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

function toSafeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Not available in production" }, { status: 404 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const category = String(formData.get("category") ?? "3D");
    const rawSlug = String(formData.get("slug") ?? "");

    if (!(file instanceof File)) {
      return Response.json({ error: "画像ファイルが指定されていません。" }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return Response.json({ error: "ファイルサイズは 20MB 以下にしてください。" }, { status: 400 });
    }

    const originalExt = path.extname(file.name).toLowerCase();
    const ext = originalExt === ".jpeg" ? ".jpg" : originalExt;
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return Response.json({ error: "対応形式は PNG / JPG / WebP です。" }, { status: 400 });
    }

    const folder = CATEGORY_DIR[category] ?? "blender";
    const baseName = path.basename(file.name, originalExt);
    const slug = toSafeSlug(rawSlug) || toSafeSlug(baseName) || `work-${Date.now()}`;

    const targetDir = path.join(process.cwd(), "public", "works", folder);
    await mkdir(targetDir, { recursive: true });

    const fileName = `${slug}${ext}`;
    const filePath = path.join(targetDir, fileName);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(filePath, buffer);

    return Response.json({
      imagePath: `/works/${folder}/${fileName}`,
      slug,
      fileName,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "アップロードに失敗しました。";
    return Response.json({ error: message }, { status: 500 });
  }
}
