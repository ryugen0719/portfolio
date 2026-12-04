import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { GridPlacement, ProjectItem } from "@/app/types";

type TabKey = "blender" | "photography" | "scratch" | "links" | "profile";
type TabLayoutConfig = {
  columns: number;
  minRows: number;
  placements: GridPlacement[];
  excludedIds?: string[];
};

type SavePayload = {
  projects: ProjectItem[];
  gridLayout: {
    columns: number;
    minRows: number;
    autoFlow?: string[];
    tabs?: Partial<Record<TabKey, TabLayoutConfig>>;
    placements: GridPlacement[];
  };
};

function formatProject(project: ProjectItem): string {
  const lines: string[] = [
    "  {",
    '    type: "project",',
    `    id: ${JSON.stringify(project.id)},`,
    `    title: ${JSON.stringify(project.title)},`,
    `    description: ${JSON.stringify(project.description)},`,
  ];
  if (project.photoSettings?.trim()) {
    lines.push(`    photoSettings: ${JSON.stringify(project.photoSettings.trim())},`);
  }
  if (project.scratchStats) {
    const s = project.scratchStats;
    lines.push(`    scratchStats: { views: ${s.views}, loves: ${s.loves}, favorites: ${s.favorites}, remixes: ${s.remixes} },`);
  }
  lines.push(`    image: ${JSON.stringify(project.image)},`);
  if (project.images && project.images.length > 0) {
    lines.push(`    images: ${JSON.stringify(project.images)},`);
  }
  if (project.video?.trim()) {
    lines.push(`    video: ${JSON.stringify(project.video.trim())},`);
  }
  const tagsStr = project.tags
    .map((tag) => `{ label: ${JSON.stringify(tag.label)}, color: ${JSON.stringify(tag.color)} }`)
    .join(", ");
  lines.push(`    tags: [${tagsStr}],`);
  lines.push(`    category: ${JSON.stringify(project.category)},`);
  lines.push(`    link: ${JSON.stringify(project.link || "#")},`);
  if (project.blenderTabOnly) lines.push("    blenderTabOnly: true,");
  if (project.photoTabOnly) lines.push("    photoTabOnly: true,");
  if (project.scratchTabOnly) lines.push("    scratchTabOnly: true,");
  lines.push("  },");
  return lines.join("\n");
}

function formatPlacement(placement: GridPlacement, indent = "    "): string {
  const parts: string[] = [];
  if (placement.itemId) parts.push(`itemId: ${JSON.stringify(placement.itemId)}`);
  parts.push(`id: ${JSON.stringify(placement.id)}`);
  parts.push(`column: ${placement.column}`);
  parts.push(`row: ${placement.row}`);
  if (placement.columnSpan && placement.columnSpan > 1) parts.push(`columnSpan: ${placement.columnSpan}`);
  if (placement.rowSpan && placement.rowSpan > 1) parts.push(`rowSpan: ${placement.rowSpan}`);
  return `${indent}{ ${parts.join(", ")} },`;
}

function formatTabs(tabs: Partial<Record<TabKey, TabLayoutConfig>> | undefined): string {
  const typeCast = 'as Partial<Record<"blender" | "photography" | "scratch" | "links" | "profile", { columns: number; minRows: number; placements: GridPlacement[]; excludedIds?: string[] }>>';
  const entries = Object.entries(tabs ?? {}).filter(([, value]) => Boolean(value));
  if (entries.length === 0) {
    return `tabs: {} ${typeCast},`;
  }
  const body = entries
    .map(([key, cfg]) => {
      if (!cfg) return "";
      const placements = cfg.placements.map((p) => formatPlacement(p, "      ")).join("\n");
      const excludedLine = cfg.excludedIds?.length
        ? `\n      excludedIds: ${JSON.stringify(cfg.excludedIds)},`
        : "";
      return `    ${key}: {\n      columns: ${cfg.columns},\n      minRows: ${cfg.minRows},${excludedLine}\n      placements: [\n${placements}\n      ],\n    },`;
    })
    .filter(Boolean)
    .join("\n");
  return `tabs: {\n${body}\n  } ${typeCast},`;
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Not available in production" }, { status: 404 });
  }

  try {
    const payload = (await request.json()) as SavePayload;
    if (!Array.isArray(payload.projects) || !payload.gridLayout || !Array.isArray(payload.gridLayout.placements)) {
      return Response.json({ error: "不正なデータ形式です。" }, { status: 400 });
    }

    const seenIds = new Set<string>();
    for (const p of payload.projects) {
      if (!p.id || !p.title || !p.image || !p.category) {
        return Response.json({ error: `必須項目が不足している作品があります: ${p.id || "(IDなし)"}` }, { status: 400 });
      }
      if (seenIds.has(p.id)) {
        return Response.json({ error: `作品IDが重複しています: ${p.id}` }, { status: 400 });
      }
      seenIds.add(p.id);
    }

    const dataPath = path.join(process.cwd(), "app", "data.tsx");
    const currentSource = await readFile(dataPath, "utf8");

    const projectsBlock = `export const projects: ProjectItem[] = [\n${payload.projects.map(formatProject).join("\n")}\n];`;
    const autoFlow = payload.gridLayout.autoFlow ?? [];
    const placementsBlock = payload.gridLayout.placements.map((p) => formatPlacement(p, "    ")).join("\n");
    const gridLayoutBlock = [
      "export const gridLayout = {",
      `  columns: ${payload.gridLayout.columns},`,
      `  minRows: ${payload.gridLayout.minRows},`,
      `  autoFlow: ${JSON.stringify(autoFlow)},`,
      `  ${formatTabs(payload.gridLayout.tabs)}`,
      "  placements: [",
      placementsBlock,
      "  ],",
      "} satisfies {",
      "  columns: number;",
      "  minRows: number;",
      "  autoFlow: string[];",
      '  tabs: Partial<Record<"blender" | "photography" | "scratch" | "links" | "profile", { columns: number; minRows: number; placements: GridPlacement[]; excludedIds?: string[] }>>;',
      "  placements: GridPlacement[];",
      "};",
    ].join("\n");

    const projectsRegex = /export const projects: ProjectItem\[\] = \[[\s\S]*?\n\];/;
    const gridLayoutRegex = /export const gridLayout = \{[\s\S]*?\} satisfies \{[\s\S]*?\};/;

    if (!projectsRegex.test(currentSource) || !gridLayoutRegex.test(currentSource)) {
      return Response.json({ error: "app/data.tsx の構造を解析できませんでした。" }, { status: 500 });
    }

    const updatedSource = currentSource
      .replace(projectsRegex, projectsBlock)
      .replace(gridLayoutRegex, gridLayoutBlock);

    await writeFile(dataPath, updatedSource, "utf8");
    return Response.json({ ok: true, projectCount: payload.projects.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存に失敗しました。";
    return Response.json({ error: message }, { status: 500 });
  }
}
