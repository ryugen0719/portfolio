"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gridLayout, itemsRegistry, projects as initialProjects } from "../data";
import { resolveGridPlacements } from "../grid-layout";
import {
  resolveSubCategoryLayout,
  type GridCategory,
  type SubCategory,
  type TabLayoutConfig,
  type UserTabLayouts,
} from "../tab-layout";
import type { GridItem, GridPlacement, ProjectItem } from "../types";

const initialMainPlacements = resolveGridPlacements(
  gridLayout.placements,
  gridLayout.autoFlow,
  gridLayout.columns,
  gridLayout.minRows,
);
const CELL_HEIGHT = 146;
const MAX_HISTORY = 40;

type EditorMode = "layout" | "works";
type EditorSnapshot = {
  mainLayout: TabLayoutConfig;
  tabLayouts: UserTabLayouts;
};

const SAVED_TAB_LAYOUTS_KEY = "portfolio-tab-layouts-v1";

const EDITABLE_TABS: { id: GridCategory; label: string }[] = [
  { id: "all", label: "メイン" },
  { id: "blender", label: "Blender" },
  { id: "photography", label: "写真" },
  { id: "scratch", label: "Scratch" },
  { id: "links", label: "リンク" },
  { id: "profile", label: "プロフィール" },
];

const WORK_CATEGORIES = [
  { value: "3D", label: "Blender / 3D", defaultTags: "Blender, 3D Art" },
  { value: "Photography", label: "写真 (Photography)", defaultTags: "Photo" },
  { value: "Scratch", label: "Scratch", defaultTags: "Scratch, Game" },
  { value: "Web", label: "Webアプリ (リンクタブ)", defaultTags: "Web, ツール" },
] as const;

const TAG_COLOR_MAP: Record<string, string> = {
  Blender: "orange",
  Scratch: "orange",
  歴史: "orange",
  Photo: "pink",
  "3D Art": "pink",
  Product: "pink",
  タイマー: "pink",
  Compositing: "pink",
  Web: "blue",
  WebGL: "cyan",
  Modeling: "cyan",
  Neon: "cyan",
  Lighting: "cyan",
  Simulation: "cyan",
  Physics: "cyan",
  Particles: "cyan",
  Typography: "cyan",
  Architecture: "cyan",
  Game: "cyan",
  Benchmark: "cyan",
  Abstract: "green",
  Nature: "green",
  Landscape: "green",
  Flower: "green",
  Monochrome: "green",
  Street: "green",
  Miniature: "green",
  Interior: "green",
  ツール: "green",
  学習: "green",
};

const PRESET_TAGS = ["Blender", "3D Art", "Modeling", "Abstract", "Lighting", "Photo", "Landscape", "Nature", "Scratch", "Web", "ツール", "学習"];

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseTagsInput(raw: string): { label: string; color: string }[] {
  const seen = new Set<string>();
  const result: { label: string; color: string }[] = [];
  for (const part of raw.split(/[,、]/)) {
    const label = part.trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    result.push({ label, color: TAG_COLOR_MAP[label] ?? "" });
  }
  return result;
}

function readSavedLayouts(): UserTabLayouts {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(SAVED_TAB_LAYOUTS_KEY) ?? "{}") as UserTabLayouts;
  } catch {
    return {};
  }
}

function cloneTabLayout(cfg: TabLayoutConfig): TabLayoutConfig {
  return {
    columns: cfg.columns,
    minRows: cfg.minRows,
    placements: cfg.placements.map((p) => ({ ...p })),
    ...(cfg.excludedIds?.length ? { excludedIds: [...cfg.excludedIds] } : {}),
  };
}

function cloneUserLayouts(layouts: UserTabLayouts): UserTabLayouts {
  const out: UserTabLayouts = {};
  for (const [k, v] of Object.entries(layouts)) {
    if (v) out[k as SubCategory] = cloneTabLayout(v);
  }
  return out;
}

type WorkFormState = {
  id: string;
  title: string;
  description: string;
  category: string;
  image: string;
  images: string[];
  photoSettings: string;
  link: string;
  tagsText: string;
  blenderTabOnly: boolean;
  photoTabOnly: boolean;
  scratchTabOnly: boolean;
  autoPlaceOnMain: boolean;
};

function createEmptyForm(category = "3D"): WorkFormState {
  const preset = WORK_CATEGORIES.find((c) => c.value === category);
  return {
    id: "",
    title: "",
    description: "",
    category,
    image: "",
    images: [],
    photoSettings: "",
    link: "",
    tagsText: preset?.defaultTags ?? "Blender",
    blenderTabOnly: false,
    photoTabOnly: false,
    scratchTabOnly: false,
    autoPlaceOnMain: category !== "Web",
  };
}

function projectToForm(project: ProjectItem): WorkFormState {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    category: project.category,
    image: project.image,
    images: [...(project.images ?? [])],
    photoSettings: project.photoSettings ?? "",
    link: project.link === "#" ? "" : project.link,
    tagsText: project.tags.map((t) => t.label).join(", "),
    blenderTabOnly: Boolean(project.blenderTabOnly),
    photoTabOnly: Boolean(project.photoTabOnly),
    scratchTabOnly: Boolean(project.scratchTabOnly),
    autoPlaceOnMain: false,
  };
}

export default function LayoutEditorPage() {
  const [mode, setMode] = useState<EditorMode>("layout");
  const [projectList, setProjectList] = useState<ProjectItem[]>(() =>
    initialProjects.map((p) => ({ ...p, tags: p.tags.map((t) => ({ ...t })) })),
  );
  const [mainLayout, setMainLayout] = useState<TabLayoutConfig>(() => ({
    columns: gridLayout.columns,
    minRows: gridLayout.minRows,
    placements: initialMainPlacements.map((p) => ({ ...p })),
  }));
  const [tabLayouts, setTabLayouts] = useState<UserTabLayouts>(() => ({ ...gridLayout.tabs, ...readSavedLayouts() }));
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [activeTab, setActiveTab] = useState<GridCategory>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Works manager states
  const [workFilter, setWorkFilter] = useState<string>("all");
  const [workSearch, setWorkSearch] = useState("");
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  const [workForm, setWorkForm] = useState<WorkFormState>(() => createEmptyForm("3D"));
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const extraFileInputRef = useRef<HTMLInputElement>(null);

  // Save / status states
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savingToDisk, setSavingToDisk] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const showNotice = useCallback((kind: "ok" | "error", text: string) => {
    setNotice({ kind, text });
  }, []);

  // Dynamic registry combining current projectList with non-project items
  const dynamicRegistry = useMemo<Record<string, GridItem>>(() => {
    const base: Record<string, GridItem> = {};
    for (const [key, value] of Object.entries(itemsRegistry)) {
      if (value.type !== "project") base[key] = value;
    }
    for (const p of projectList) {
      base[p.id] = p;
    }
    return base;
  }, [projectList]);

  const itemIdsForTab = useCallback((tab: GridCategory): string[] => {
    if (tab === "all") return Object.keys(dynamicRegistry);
    if (tab === "blender") return ["brand", ...projectList.filter((p) => p.tags.some((t) => t.label === "Blender") || p.category === "3D").map((p) => p.id)];
    if (tab === "photography") return ["brand", "sectionPhotoSpring", "sectionPhotoNature", "sectionPhotoArch", "sectionPhotoMono", ...projectList.filter((p) => p.category === "Photography").map((p) => p.id)].filter((id) => id in dynamicRegistry);
    if (tab === "scratch") {
      return [
        "brand",
        "scratchBlockStart",
        "scratchBlockLongJump",
        "scratchBlockControls",
        "scratchBlockClone",
        "scratchBlockMath",
        "scratchMiniMove",
        "scratchMiniLooks",
        "scratchMiniWait",
        "scratchMiniVar",
        "scratchMiniRandom",
        "scratchMiniKey",
        ...projectList.filter((p) => p.category === "Scratch").map((p) => p.id),
      ].filter((id) => id in dynamicRegistry);
    }
    if (tab === "links") {
      const socials = Object.values(dynamicRegistry).filter((i) => i.type === "socialLink").map((i) => i.id);
      return ["brand", "sectionSns", "sectionWebApps", ...projectList.filter((p) => p.category === "Web").map((p) => p.id), ...socials].filter((id) => id in dynamicRegistry);
    }
    return ["brand", "sectionProfile", "about", "creativeFocus", "journey", "archiveStats", "skills", "specs", "apps", "visualizer", "iss", "countdown", "deepSpace", "solarWeather", "skyLight", "lifeMatrix", "synthSeq", "quote"].filter((id) => id in dynamicRegistry);
  }, [dynamicRegistry, projectList]);

  // Uses the exact same shared resolver as PortfolioPage so /layout-editor matches live view 100%
  const resolveSubTab = useCallback((tab: SubCategory, saved?: TabLayoutConfig): TabLayoutConfig => {
    const resolved = resolveSubCategoryLayout({
      category: tab,
      mainColumns: mainLayout.columns,
      mainMinRows: mainLayout.minRows,
      mainPlacements: mainLayout.placements,
      registry: dynamicRegistry,
      allProjects: projectList,
      savedLayout: saved,
    });
    return {
      columns: resolved.columns,
      minRows: resolved.minRows,
      placements: resolved.placements,
      ...(saved?.excludedIds?.length ? { excludedIds: [...saved.excludedIds] } : {}),
    };
  }, [dynamicRegistry, mainLayout.columns, mainLayout.minRows, mainLayout.placements, projectList]);

  const currentTabState: TabLayoutConfig = useMemo(() => {
    if (activeTab === "all") return mainLayout;
    return resolveSubTab(activeTab, tabLayouts[activeTab]);
  }, [activeTab, mainLayout, resolveSubTab, tabLayouts]);

  const { columns, minRows, placements } = currentTabState;

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-(MAX_HISTORY - 1)),
      { mainLayout: cloneTabLayout(mainLayout), tabLayouts: cloneUserLayouts(tabLayouts) },
    ]);
    setRedoStack([]);
  }, [mainLayout, tabLayouts]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r.slice(-(MAX_HISTORY - 1)),
        { mainLayout: cloneTabLayout(mainLayout), tabLayouts: cloneUserLayouts(tabLayouts) },
      ]);
      setMainLayout(last.mainLayout);
      setTabLayouts(last.tabLayouts);
      setHasUnsavedChanges(true);
      return prev.slice(0, -1);
    });
  }, [mainLayout, tabLayouts]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u.slice(-(MAX_HISTORY - 1)),
        { mainLayout: cloneTabLayout(mainLayout), tabLayouts: cloneUserLayouts(tabLayouts) },
      ]);
      setMainLayout(next.mainLayout);
      setTabLayouts(next.tabLayouts);
      setHasUnsavedChanges(true);
      return prev.slice(0, -1);
    });
  }, [mainLayout, tabLayouts]);

  const updateCurrentTabState = useCallback((updater: (prev: TabLayoutConfig) => TabLayoutConfig) => {
    pushHistory();
    if (activeTab === "all") {
      setMainLayout((prev) => updater(prev));
    } else {
      setTabLayouts((prev) => {
        const base = resolveSubTab(activeTab, prev[activeTab]);
        return { ...prev, [activeTab]: updater(base) };
      });
    }
    setHasUnsavedChanges(true);
  }, [activeTab, pushHistory, resolveSubTab]);

  const labelFor = (id: string, itemId = id) => {
    if (itemId === "brand") return "ロゴ";
    if (itemId === "countdown") return `Countdown to ${new Date().getFullYear() + 1}`;
    if (itemId === "creativeFocus") return "What I Make";
    if (itemId === "journey") return "Journey";
    if (itemId === "archiveStats") return "Works Archive";
    if (itemId === "deepSpace") return "NASA Deep Space";
    if (itemId === "solarWeather") return "Solar & Aurora";
    if (itemId === "skyLight") return "Tokyo Golden Hour";
    if (itemId === "lifeMatrix") return "8×8 Life Matrix";
    if (itemId === "synthSeq") return "Ambient Sequencer";
    const item = dynamicRegistry[itemId];
    if (item?.type === "project") return item.title;
    if (item?.type === "socialLink") return item.name;
    if (item?.type === "section") return `見出し: ${item.title}`;
    if (item?.type === "scratchBlock") return `ブロック: ${item.title}`;
    return itemId.replaceAll("-", " ");
  };

  const imageFor = (id: string, itemId = id) => {
    const item = dynamicRegistry[itemId];
    if (item?.type === "project") return item.image;
    if (item?.type === "scratchBlock") return item.src;
    return null;
  };

  const selected = placements.find((placement) => placement.id === selectedId) ?? null;
  const minOccupiedRows = Math.max(1, ...placements.map((placement) => placement.row + (placement.rowSpan ?? 1)));
  const rows = Math.max(minRows, minOccupiedRows);
  const minColumns = Math.max(1, ...placements.map((placement) => placement.column + (placement.columnSpan ?? 1)));
  const placedIds = new Set(placements.map((placement) => placement.itemId ?? placement.id));
  const unplaced = itemIdsForTab(activeTab).filter((id) => !placedIds.has(id));

  const canPlace = useCallback((id: string, column: number, row: number, current = placements, cols = columns) => {
    const moving = current.find((placement) => placement.id === id);
    if (!moving || column < 0 || row < 0 || column + (moving.columnSpan ?? 1) > cols) return false;
    const width = moving.columnSpan ?? 1;
    const height = moving.rowSpan ?? 1;
    return !current.some((other) => {
      if (other.id === id) return false;
      const otherWidth = other.columnSpan ?? 1;
      const otherHeight = other.rowSpan ?? 1;
      return column < other.column + otherWidth && column + width > other.column &&
        row < other.row + otherHeight && row + height > other.row;
    });
  }, [columns, placements]);

  const canSwap = useCallback((sourceId: string, targetId: string) => {
    if (sourceId === targetId) return false;
    const source = placements.find((p) => p.id === sourceId);
    const target = placements.find((p) => p.id === targetId);
    if (!source || !target) return false;
    const sW = source.columnSpan ?? 1;
    const tW = target.columnSpan ?? 1;
    if (target.column + sW > columns || source.column + tW > columns) return false;
    const swapped = placements.map((p) => {
      if (p.id === sourceId) return { ...p, column: target.column, row: target.row };
      if (p.id === targetId) return { ...p, column: source.column, row: source.row };
      return p;
    });
    const hasOverlap = swapped.some((a, idx) => {
      const aW = a.columnSpan ?? 1;
      const aH = a.rowSpan ?? 1;
      return swapped.some((b, jdx) => {
        if (jdx <= idx) return false;
        const bW = b.columnSpan ?? 1;
        const bH = b.rowSpan ?? 1;
        return a.column < b.column + bW && a.column + aW > b.column &&
          a.row < b.row + bH && a.row + aH > b.row;
      });
    });
    return !hasOverlap;
  }, [columns, placements]);

  const swapTiles = useCallback((sourceId: string, targetId: string) => {
    if (!canSwap(sourceId, targetId)) return;
    updateCurrentTabState((prev) => {
      const source = prev.placements.find((p) => p.id === sourceId);
      const target = prev.placements.find((p) => p.id === targetId);
      if (!source || !target) return prev;
      return {
        ...prev,
        placements: prev.placements.map((p) => {
          if (p.id === sourceId) return { ...p, column: target.column, row: target.row };
          if (p.id === targetId) return { ...p, column: source.column, row: source.row };
          return p;
        }),
      };
    });
    setSelectedId(sourceId);
  }, [canSwap, updateCurrentTabState]);

  function firstOpenCellIn(list: GridPlacement[], cols: number, totalRows: number, width = 1, height = 1) {
    for (let row = 0; row < totalRows + 12; row++) {
      for (let column = 0; column < cols; column++) {
        if (column + width > cols) continue;
        const overlaps = list.some((other) =>
          column < other.column + (other.columnSpan ?? 1) && column + width > other.column &&
          row < other.row + (other.rowSpan ?? 1) && row + height > other.row,
        );
        if (!overlaps) return { column, row };
      }
    }
    return null;
  }

  const moveTo = useCallback((id: string, column: number, row: number) => {
    if (!canPlace(id, column, row)) return;
    updateCurrentTabState((prev) => ({
      ...prev,
      placements: prev.placements.map((p) => (p.id === id ? { ...p, column, row } : p)),
    }));
    setSelectedId(id);
  }, [canPlace, updateCurrentTabState]);

  function addItem(id: string) {
    const open = firstOpenCellIn(placements, columns, rows);
    if (!open) return;
    updateCurrentTabState((prev) => {
      const nextExcluded = (prev.excludedIds ?? []).filter((excludedId) => excludedId !== id);
      return {
        ...prev,
        placements: [...prev.placements, { id, ...open }],
        ...(nextExcluded.length ? { excludedIds: nextExcluded } : { excludedIds: undefined }),
      };
    });
    setSelectedId(id);
  }

  function duplicateSelected() {
    if (!selected) return;
    const sourceId = selected.itemId ?? selected.id;
    const open = firstOpenCellIn(placements, columns, rows, selected.columnSpan ?? 1, selected.rowSpan ?? 1);
    if (!open) return;
    let number = 2;
    while (placements.some((p) => p.id === `${sourceId}__${number}`)) number++;
    const id = `${sourceId}__${number}`;
    updateCurrentTabState((prev) => ({
      ...prev,
      placements: [...prev.placements, { ...selected, ...open, id, itemId: sourceId }],
    }));
    setSelectedId(id);
  }

  function resizeSelected(key: "columnSpan" | "rowSpan", delta: number) {
    if (!selected) return;
    const nextSize = (selected[key] ?? 1) + delta;
    if (nextSize < 1 || (key === "columnSpan" && selected.column + nextSize > columns)) return;
    const candidate = placements.map((p) => (p.id === selected.id ? { ...p, [key]: nextSize } : p));
    if (!canPlace(selected.id, selected.column, selected.row, candidate)) return;
    updateCurrentTabState((prev) => ({ ...prev, placements: candidate }));
  }

  function changeTabColumns(nextColumns: number) {
    if (nextColumns >= columns) {
      updateCurrentTabState((prev) => ({ ...prev, columns: nextColumns }));
      return;
    }
    const arranged: GridPlacement[] = [];
    for (const placement of [...placements].sort((a, b) => a.row - b.row || a.column - b.column)) {
      const width = Math.min(placement.columnSpan ?? 1, nextColumns);
      const height = placement.rowSpan ?? 1;
      let position: { column: number; row: number } | null = null;
      const fits = (column: number, row: number) => !arranged.some((other) =>
        column < other.column + (other.columnSpan ?? 1) && column + width > other.column &&
        row < other.row + (other.rowSpan ?? 1) && row + height > other.row,
      );
      if (placement.column + width <= nextColumns && fits(placement.column, placement.row)) {
        position = { column: placement.column, row: placement.row };
      } else {
        for (let row = 0; position === null; row++) {
          for (let column = 0; column <= nextColumns - width; column++) {
            if (fits(column, row)) { position = { column, row }; break; }
          }
        }
      }
      arranged.push({ ...placement, ...(position ?? { column: placement.column, row: placement.row }), columnSpan: width });
    }
    updateCurrentTabState((prev) => ({ ...prev, columns: nextColumns, placements: arranged }));
  }

  function changeTabRows(nextRows: number) {
    updateCurrentTabState((prev) => ({ ...prev, minRows: Math.max(minOccupiedRows, nextRows) }));
  }

  function compactEmptyRows() {
    updateCurrentTabState((prev) => {
      const sorted = [...prev.placements].sort((a, b) => a.row - b.row || a.column - b.column);
      const compacted: GridPlacement[] = [];
      for (const p of sorted) {
        const w = p.columnSpan ?? 1;
        const h = p.rowSpan ?? 1;
        let targetRow = p.row;
        while (targetRow > 0) {
          const nextRow = targetRow - 1;
          const overlaps = compacted.some((other) =>
            p.column < other.column + (other.columnSpan ?? 1) && p.column + w > other.column &&
            nextRow < other.row + (other.rowSpan ?? 1) && nextRow + h > other.row,
          );
          if (overlaps) break;
          targetRow = nextRow;
        }
        compacted.push({ ...p, row: targetRow });
      }
      const nextMinRows = Math.max(1, ...compacted.map((p) => p.row + (p.rowSpan ?? 1)));
      return { ...prev, minRows: nextMinRows, placements: compacted };
    });
    showNotice("ok", "空き行を上方向に詰めました。");
  }

  const unplaceSelected = useCallback(() => {
    if (!selected) return;
    const removedKey = selected.itemId ?? selected.id;
    updateCurrentTabState((prev) => {
      const remaining = prev.placements.filter((p) => p.id !== selected.id);
      const stillPresent = remaining.some((p) => (p.itemId ?? p.id) === removedKey);
      const nextExcluded = stillPresent
        ? (prev.excludedIds ?? [])
        : Array.from(new Set([...(prev.excludedIds ?? []), removedKey]));
      return {
        ...prev,
        placements: remaining,
        ...(nextExcluded.length ? { excludedIds: nextExcluded } : {}),
      };
    });
    setSelectedId(null);
  }, [selected, updateCurrentTabState]);

  function resetCurrentTab() {
    pushHistory();
    if (activeTab === "all") {
      setMainLayout({
        columns: gridLayout.columns,
        minRows: gridLayout.minRows,
        placements: initialMainPlacements.map((p) => ({ ...p })),
      });
    } else {
      const nextLocal = readSavedLayouts();
      delete nextLocal[activeTab];
      window.localStorage.setItem(SAVED_TAB_LAYOUTS_KEY, JSON.stringify(nextLocal));
      window.dispatchEvent(new Event("portfolio-layout-saved"));
      setTabLayouts((prev) => {
        const next = { ...prev };
        if (gridLayout.tabs[activeTab]) next[activeTab] = gridLayout.tabs[activeTab];
        else delete next[activeTab];
        return next;
      });
    }
    setSelectedId(null);
    setHasUnsavedChanges(true);
    showNotice("ok", "現在のタブを初期配置に戻しました。");
  }

  async function handleFileUpload(file: File) {
    setUploading(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", workForm.category);
      const suggestedSlug = workForm.id.trim() || toSlug(file.name.replace(/\.[^.]+$/, ""));
      if (suggestedSlug) fd.append("slug", suggestedSlug);

      const response = await fetch("/api/editor/upload", { method: "POST", body: fd });
      const data = (await response.json()) as { imagePath?: string; slug?: string; error?: string };
      if (!response.ok || !data.imagePath) {
        throw new Error(data.error || "アップロードに失敗しました。");
      }
      setWorkForm((prev) => ({
        ...prev,
        image: data.imagePath!,
        id: prev.id.trim() || data.slug || prev.id,
      }));
      showNotice("ok", `画像をアップロードしました: ${data.imagePath}`);
    } catch (error) {
      showNotice("error", error instanceof Error ? error.message : "アップロードに失敗しました。");
    } finally {
      setUploading(false);
    }
  }

  async function handleExtraFileUpload(file: File) {
    setUploading(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", workForm.category);
      const baseSlug = workForm.id.trim() || toSlug(file.name.replace(/\.[^.]+$/, "")) || "work";
      fd.append("slug", `${baseSlug}-${workForm.images.length + 2}`);

      const response = await fetch("/api/editor/upload", { method: "POST", body: fd });
      const data = (await response.json()) as { imagePath?: string; error?: string };
      if (!response.ok || !data.imagePath) {
        throw new Error(data.error || "追加画像のアップロードに失敗しました。");
      }
      setWorkForm((prev) => ({
        ...prev,
        images: prev.images.includes(data.imagePath!) ? prev.images : [...prev.images, data.imagePath!],
      }));
      showNotice("ok", `サブ画像を追加しました: ${data.imagePath}`);
    } catch (error) {
      showNotice("error", error instanceof Error ? error.message : "追加画像のアップロードに失敗しました。");
    } finally {
      setUploading(false);
    }
  }

  function handleSaveWorkForm(event: React.FormEvent) {
    event.preventDefault();
    const id = toSlug(workForm.id);
    const title = workForm.title.trim();
    const description = workForm.description.trim();
    const image = workForm.image.trim();
    const tags = parseTagsInput(workForm.tagsText);

    if (!id) {
      showNotice("error", "作品ID（英数字とハイフン）を入力してください。");
      return;
    }
    if (!title) {
      showNotice("error", "タイトルを入力してください。");
      return;
    }
    if (!image) {
      showNotice("error", "画像をアップロードするか、画像パスを指定してください。");
      return;
    }
    if (editingWorkId !== id && projectList.some((p) => p.id === id)) {
      showNotice("error", `作品ID「${id}」はすでに使われています。別のIDを指定してください。`);
      return;
    }

    const existingProject = editingWorkId ? projectList.find((p) => p.id === editingWorkId) : undefined;
    const cleanedImages = workForm.images.map((s) => s.trim()).filter((s) => s && s !== image);
    const nextProject: ProjectItem = {
      type: "project",
      id,
      title,
      description: description || `${title}の作品です。`,
      ...(workForm.photoSettings.trim() ? { photoSettings: workForm.photoSettings.trim() } : {}),
      ...(existingProject?.scratchStats ? { scratchStats: existingProject.scratchStats } : {}),
      image,
      ...(cleanedImages.length > 0 ? { images: cleanedImages } : {}),
      tags: tags.length > 0 ? tags : [{ label: workForm.category === "Photography" ? "Photo" : workForm.category, color: "" }],
      category: workForm.category,
      link: workForm.link.trim() || "#",
      ...(workForm.blenderTabOnly ? { blenderTabOnly: true } : {}),
      ...(workForm.photoTabOnly ? { photoTabOnly: true } : {}),
      ...(workForm.scratchTabOnly ? { scratchTabOnly: true } : {}),
    };

    if (editingWorkId) {
      setProjectList((prev) => prev.map((p) => (p.id === editingWorkId ? nextProject : p)));
      if (editingWorkId !== id) {
        setMainLayout((prev) => ({
          ...prev,
          placements: prev.placements.map((p) =>
            p.id === editingWorkId ? { ...p, id } : p.itemId === editingWorkId ? { ...p, itemId: id } : p,
          ),
        }));
      }
      setEditingWorkId(id);
      showNotice("ok", `「${title}」を更新しました。右上の「サイトへ保存」で data.tsx に反映されます。`);
    } else {
      setProjectList((prev) => [nextProject, ...prev]);
      if (workForm.autoPlaceOnMain && !workForm.blenderTabOnly && !workForm.photoTabOnly && !workForm.scratchTabOnly && workForm.category !== "Web") {
        setMainLayout((prev) => {
          const maxR = Math.max(prev.minRows, ...prev.placements.map((p) => p.row + (p.rowSpan ?? 1)));
          const open = firstOpenCellIn(prev.placements, prev.columns, maxR);
          if (!open) return prev;
          return { ...prev, placements: [...prev.placements, { id, ...open }] };
        });
      }
      setEditingWorkId(id);
      showNotice("ok", `「${title}」を追加しました。右上の「サイトへ保存」で data.tsx に反映されます。`);
    }
    setHasUnsavedChanges(true);
  }

  function handleDeleteWork(id: string) {
    const target = projectList.find((p) => p.id === id);
    if (!target) return;
    if (!window.confirm(`「${target.title}」を作品一覧とキャンバス配置から削除しますか？`)) return;

    pushHistory();
    setProjectList((prev) => prev.filter((p) => p.id !== id));
    setMainLayout((prev) => ({
      ...prev,
      placements: prev.placements.filter((p) => p.id !== id && p.itemId !== id),
    }));
    setTabLayouts((prev) => {
      const next: UserTabLayouts = {};
      for (const [key, cfg] of Object.entries(prev)) {
        if (!cfg) continue;
        next[key as SubCategory] = {
          ...cfg,
          placements: cfg.placements.filter((p) => p.id !== id && p.itemId !== id),
        };
      }
      return next;
    });
    if (editingWorkId === id) {
      setEditingWorkId(null);
      setWorkForm(createEmptyForm("3D"));
    }
    if (selectedId === id) setSelectedId(null);
    setHasUnsavedChanges(true);
    showNotice("ok", `「${target.title}」を削除しました。「サイトへ保存」で確定します。`);
  }

  const saveAllToDataFile = useCallback(async () => {
    setSavingToDisk(true);
    setNotice(null);
    try {
      const response = await fetch("/api/editor/save-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projects: projectList,
          gridLayout: {
            columns: mainLayout.columns,
            minRows: Math.max(mainLayout.minRows, ...mainLayout.placements.map((p) => p.row + (p.rowSpan ?? 1))),
            autoFlow: [],
            tabs: tabLayouts,
            placements: mainLayout.placements,
          },
        }),
      });
      const data = (await response.json()) as { ok?: boolean; projectCount?: number; error?: string };
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "保存に失敗しました。");
      }
      // Clear localStorage override so the live site reads the exact persisted data.tsx
      window.localStorage.removeItem(SAVED_TAB_LAYOUTS_KEY);
      window.dispatchEvent(new Event("portfolio-layout-saved"));
      setHasUnsavedChanges(false);
      showNotice("ok", `app/data.tsx に保存しました（全 ${data.projectCount} 作品）。本物の画面と同期されています。`);
    } catch (error) {
      showNotice("error", error instanceof Error ? error.message : "保存に失敗しました。");
    } finally {
      setSavingToDisk(false);
    }
  }, [mainLayout.columns, mainLayout.minRows, mainLayout.placements, projectList, showNotice, tabLayouts]);

  // Keyboard shortcuts for layout editor
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inInput = Boolean(target?.closest("input, textarea, select, [contenteditable='true']"));

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveAllToDataFile();
        return;
      }
      if (inInput || mode !== "layout") return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.key === "Escape") {
        setSelectedId(null);
        return;
      }
      if (!selected) return;

      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveTo(selected.id, selected.column, selected.row - 1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        moveTo(selected.id, selected.column, selected.row + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveTo(selected.id, selected.column - 1, selected.row);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        moveTo(selected.id, selected.column + 1, selected.row);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        unplaceSelected();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedo, handleUndo, mode, moveTo, saveAllToDataFile, selected, unplaceSelected]);

  const exportSnippet = (() => {
    const formatPlacement = (p: GridPlacement) => {
      const parts = [
        p.itemId ? `itemId: "${p.itemId}"` : null,
        `id: "${p.id}"`,
        `column: ${p.column}`,
        `row: ${p.row}`,
        p.columnSpan && p.columnSpan > 1 ? `columnSpan: ${p.columnSpan}` : null,
        p.rowSpan && p.rowSpan > 1 ? `rowSpan: ${p.rowSpan}` : null,
      ].filter(Boolean);
      return `    { ${parts.join(", ")} },`;
    };
    const lines = placements.map(formatPlacement).join("\n");
    if (activeTab === "all") {
      return `columns: ${columns},\nminRows: ${rows},\nplacements: [\n${lines}\n],`;
    }
    return `${activeTab}: {\n  columns: ${columns},\n  minRows: ${rows},\n  placements: [\n${lines}\n  ],\n},`;
  })();

  async function copyExportSnippet() {
    try {
      await navigator.clipboard.writeText(exportSnippet);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  }

  const filteredProjects = useMemo(() => {
    const q = workSearch.trim().toLowerCase();
    return projectList.filter((p) => {
      if (workFilter !== "all" && p.category !== workFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.label.toLowerCase().includes(q))
      );
    });
  }, [projectList, workFilter, workSearch]);

  const slots = Array.from({ length: columns * rows }, (_, index) => ({
    column: index % columns,
    row: Math.floor(index / columns),
  }));

  const selectedProject = selected ? projectList.find((p) => p.id === (selected.itemId ?? selected.id)) ?? null : null;

  return (
    <main className="layout-editor">
      <header className="layout-editor__header">
        <div>
          <p className="layout-editor__eyebrow">RYUGEN / STUDIO CMS</p>
          <h1>Portfolio Studio Editor</h1>
          <p className="layout-editor__description">
            本物の画面と同一ロジックで配置を表示。ドラッグ入れ替え・矢印キー移動・Undo/Redo・画像アップロードに対応します。
          </p>
        </div>
        <div className="layout-editor__header-actions">
          <div className="layout-editor__mode-switch" role="tablist" aria-label="エディタモード">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "layout"}
              className={mode === "layout" ? "is-active" : ""}
              onClick={() => setMode("layout")}
            >
              レイアウト配置
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "works"}
              className={mode === "works" ? "is-active" : ""}
              onClick={() => setMode("works")}
            >
              作品・画像管理 ({projectList.length})
            </button>
          </div>
          <button
            type="button"
            className={`layout-editor__button layout-editor__button--primary${hasUnsavedChanges ? " is-dirty" : ""}`}
            onClick={() => void saveAllToDataFile()}
            disabled={savingToDisk}
          >
            {savingToDisk ? "保存中..." : hasUnsavedChanges ? "● サイトへ保存 (Ctrl+S)" : "サイトへ保存 (data.tsx)"}
          </button>
          <Link href="/" className="layout-editor__button">ポートフォリオへ戻る</Link>
        </div>
      </header>

      {notice && (
        <div className={`layout-editor__notice layout-editor__notice--${notice.kind}`} role="status">
          <span>{notice.text}</span>
          <button type="button" aria-label="通知を閉じる" onClick={() => setNotice(null)}>×</button>
        </div>
      )}

      {mode === "layout" ? (
        <section className="layout-editor__workspace">
          <div className="layout-editor__board-panel">
            <div className="layout-editor__board-top">
              <nav className="layout-editor__tab-picker" aria-label="編集するタブ">
                {EDITABLE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={activeTab === tab.id ? "is-active" : ""}
                    aria-pressed={activeTab === tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setSelectedId(null);
                      setDraggedId(null);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
              <div className="layout-editor__history-controls">
                <button type="button" onClick={handleUndo} disabled={undoStack.length === 0} title="元に戻す (Ctrl+Z)">↶ 戻す</button>
                <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="やり直す (Ctrl+Y)">↷ やり直す</button>
                <button type="button" onClick={compactEmptyRows} title="空き行を上へ詰める">空き行を詰める</button>
                <button type="button" onClick={resetCurrentTab}>初期配置に戻す</button>
              </div>
            </div>

            <div className="layout-editor__board-toolbar">
              <div>
                <span className="layout-editor__eyebrow">EXHIBITION CANVAS</span>
                <p>{placements.length} items <span>/</span> {columns} 列 × {rows} 行</p>
              </div>
              <div className="layout-editor__column-control">
                <span>列数</span>
                {activeTab === "all" ? (
                  <>
                    <button type="button" aria-label="列数を減らす" onClick={() => updateCurrentTabState((p) => ({ ...p, columns: Math.max(minColumns, p.columns - 1) }))} disabled={columns <= minColumns}>−</button>
                    <strong>{columns}</strong>
                    <button type="button" aria-label="列数を増やす" onClick={() => updateCurrentTabState((p) => ({ ...p, columns: p.columns + 1 }))}>＋</button>
                  </>
                ) : (
                  <>
                    <button type="button" aria-label="列数を減らす" onClick={() => changeTabColumns(Math.max(1, columns - 1))} disabled={columns <= 1}>−</button>
                    <strong>{columns}</strong>
                    <button type="button" aria-label="列数を増やす" onClick={() => changeTabColumns(columns + 1)}>＋</button>
                  </>
                )}
                <span>行数</span>
                <button type="button" aria-label="行数を減らす" onClick={() => changeTabRows(rows - 1)} disabled={rows <= minOccupiedRows}>−</button>
                <strong>{rows}</strong>
                <button type="button" aria-label="行数を増やす" onClick={() => changeTabRows(rows + 1)}>＋</button>
              </div>
            </div>

            <div className="layout-editor__scroll">
              <div
                className="layout-editor__grid"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(132px, 1fr))`, gridAutoRows: `${CELL_HEIGHT}px` }}
              >
                {slots.map(({ column, row }) => {
                  const free = !placements.some((placement) =>
                    column >= placement.column && column < placement.column + (placement.columnSpan ?? 1) &&
                    row >= placement.row && row < placement.row + (placement.rowSpan ?? 1),
                  );
                  const acceptsDrop = draggedId ? canPlace(draggedId, column, row) : false;
                  return (
                    <button
                      type="button"
                      key={`slot-${column}-${row}`}
                      className={`layout-editor__slot${free ? " is-empty" : " is-covered"}${acceptsDrop ? " can-drop" : ""}`}
                      style={{ gridColumn: column + 1, gridRow: row + 1 }}
                      aria-label={`列${column + 1}、行${row + 1}${free ? " 空きマス" : " 使用中"}`}
                      onDragOver={(event) => { if (acceptsDrop) event.preventDefault(); }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const id = event.dataTransfer.getData("text/plain") || draggedId;
                        if (id) moveTo(id, column, row);
                        setDraggedId(null);
                      }}
                      onClick={() => {
                        if (selectedId && free) moveTo(selectedId, column, row);
                      }}
                      disabled={!free && !acceptsDrop}
                    >
                      {free && <span>{column + 1} — {row + 1}</span>}
                    </button>
                  );
                })}

                {placements.map((placement) => {
                  const image = imageFor(placement.id, placement.itemId);
                  const swappable = Boolean(draggedId && draggedId !== placement.id && canSwap(draggedId, placement.id));
                  return (
                    <button
                      type="button"
                      key={placement.id}
                      draggable
                      className={`layout-editor__tile${selectedId === placement.id ? " is-selected" : ""}${draggedId === placement.id ? " is-dragging" : ""}${swappable ? " can-swap" : ""}`}
                      style={{
                        gridColumn: `${placement.column + 1} / span ${placement.columnSpan ?? 1}`,
                        gridRow: `${placement.row + 1} / span ${placement.rowSpan ?? 1}`,
                      }}
                      onClick={() => setSelectedId(placement.id)}
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", placement.id);
                        event.dataTransfer.effectAllowed = "move";
                        setDraggedId(placement.id);
                      }}
                      onDragOver={(event) => {
                        if (swappable) event.preventDefault();
                      }}
                      onDrop={(event) => {
                        if (!swappable) return;
                        event.preventDefault();
                        const id = event.dataTransfer.getData("text/plain") || draggedId;
                        if (id) swapTiles(id, placement.id);
                        setDraggedId(null);
                      }}
                      onDragEnd={() => setDraggedId(null)}
                    >
                      {image ? <Image src={image} alt="" fill sizes="240px" /> : <span className="layout-editor__tile-monogram">{labelFor(placement.id, placement.itemId).slice(0, 2).toUpperCase()}</span>}
                      <span className="layout-editor__tile-shade" />
                      <span className="layout-editor__tile-label">{labelFor(placement.id, placement.itemId)}</span>
                      <span className="layout-editor__tile-coordinate">{placement.column + 1}, {placement.row + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="layout-editor__hint">空きマスへドラッグで移動、別カードの上へドロップで入れ替え（スワップ）。選択中に空きマスをクリックしても移動できます。</p>
            <p className="layout-editor__shortcuts">SHORTCUTS: ↑↓←→ 移動 · Delete 配置解除 · Ctrl+Z 戻す · Ctrl+Y やり直す · Ctrl+S 保存 · Esc 選択解除</p>
          </div>

          <aside className="layout-editor__sidebar">
            <section className="layout-editor__card">
              <p className="layout-editor__eyebrow">SELECTED ITEM</p>
              {selected ? (
                <>
                  <h2>{labelFor(selected.id, selected.itemId)}</h2>
                  <p className="layout-editor__coordinates">列 {selected.column + 1} ・ 行 {selected.row + 1}</p>
                  <div className="layout-editor__control-group">
                    <span>横幅</span>
                    <button type="button" onClick={() => resizeSelected("columnSpan", -1)} aria-label="横幅を小さく">−</button>
                    <strong>{selected.columnSpan ?? 1}</strong>
                    <button type="button" onClick={() => resizeSelected("columnSpan", 1)} aria-label="横幅を大きく">＋</button>
                  </div>
                  <div className="layout-editor__control-group">
                    <span>高さ</span>
                    <button type="button" onClick={() => resizeSelected("rowSpan", -1)} aria-label="高さを小さく">−</button>
                    <strong>{selected.rowSpan ?? 1}</strong>
                    <button type="button" onClick={() => resizeSelected("rowSpan", 1)} aria-label="高さを大きく">＋</button>
                  </div>
                  <div className="layout-editor__move-controls">
                    <button type="button" onClick={() => moveTo(selected.id, selected.column, selected.row - 1)}>上へ</button>
                    <button type="button" onClick={() => moveTo(selected.id, selected.column - 1, selected.row)}>左へ</button>
                    <button type="button" onClick={() => moveTo(selected.id, selected.column + 1, selected.row)}>右へ</button>
                    <button type="button" onClick={() => moveTo(selected.id, selected.column, selected.row + 1)}>下へ</button>
                  </div>
                  <div className="layout-editor__selected-actions">
                    {selectedProject && (
                      <button
                        type="button"
                        className="layout-editor__copy-button"
                        onClick={() => {
                          setEditingWorkId(selectedProject.id);
                          setWorkForm(projectToForm(selectedProject));
                          setMode("works");
                        }}
                      >
                        作品情報を編集
                      </button>
                    )}
                    <button type="button" className="layout-editor__text-button" onClick={duplicateSelected}>カードを複製</button>
                    <button type="button" className="layout-editor__text-button" onClick={unplaceSelected}>配置から外す</button>
                  </div>
                </>
              ) : <p className="layout-editor__empty-state">配置したい作品を選択してください。</p>}
            </section>

            <section className="layout-editor__card">
              <div className="layout-editor__export-heading">
                <p className="layout-editor__eyebrow">UNPLACED WORKS</p>
                <button
                  type="button"
                  className="layout-editor__text-button"
                  style={{ marginTop: 0 }}
                  onClick={() => {
                    setEditingWorkId(null);
                    setWorkForm(createEmptyForm("3D"));
                    setMode("works");
                  }}
                >
                  ＋ 新規アップロード
                </button>
              </div>
              {unplaced.length ? (
                <div className="layout-editor__unplaced-list">
                  {unplaced.map((id) => {
                    const image = imageFor(id);
                    return (
                      <button type="button" key={id} onClick={() => addItem(id)}>
                        <span className="layout-editor__unplaced-thumb">
                          {image ? <Image src={image} alt="" fill sizes="44px" /> : labelFor(id).slice(0, 2).toUpperCase()}
                        </span>
                        <span>{labelFor(id)}</span>
                        <span aria-hidden="true">＋</span>
                      </button>
                    );
                  })}
                </div>
              ) : <p className="layout-editor__empty-state">すべての作品が配置されています。</p>}
            </section>

            <section className="layout-editor__card layout-editor__export-card">
              <div className="layout-editor__export-heading">
                <div><p className="layout-editor__eyebrow">EXPORT SNIPPET</p><h2>配置コード</h2></div>
                <button type="button" className="layout-editor__copy-button" onClick={copyExportSnippet}>{copiedCode ? "コピーしました" : "コピー"}</button>
              </div>
              <p className="layout-editor__export-help">上部の「サイトへ保存」で自動反映されます。手動で控えたい場合は下のコードをコピーできます。</p>
              <textarea readOnly value={exportSnippet} aria-label="data.tsx 用の配置コード" />
            </section>
          </aside>
        </section>
      ) : (
        <section className="layout-editor__works-workspace">
          <div className="layout-editor__board-panel">
            <div className="layout-editor__works-toolbar">
              <div className="layout-editor__tab-picker" style={{ marginBottom: 0 }}>
                {[
                  { id: "all", label: `すべて (${projectList.length})` },
                  { id: "3D", label: "Blender" },
                  { id: "Photography", label: "写真" },
                  { id: "Scratch", label: "Scratch" },
                  { id: "Web", label: "Web" },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={workFilter === cat.id ? "is-active" : ""}
                    onClick={() => setWorkFilter(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="layout-editor__works-search-row">
                <input
                  type="search"
                  className="layout-editor__input"
                  placeholder="タイトル・ID・タグで検索..."
                  value={workSearch}
                  onChange={(e) => setWorkSearch(e.target.value)}
                />
                <button
                  type="button"
                  className="layout-editor__copy-button"
                  onClick={() => {
                    setEditingWorkId(null);
                    setWorkForm(createEmptyForm(workFilter === "all" ? "3D" : workFilter));
                  }}
                >
                  ＋ 新しい作品
                </button>
              </div>
            </div>

            <div className="layout-editor__works-grid">
              {filteredProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className={`layout-editor__work-card${editingWorkId === project.id ? " is-selected" : ""}`}
                  onClick={() => {
                    setEditingWorkId(project.id);
                    setWorkForm(projectToForm(project));
                  }}
                >
                  <div className="layout-editor__work-thumb">
                    <Image src={project.image} alt={project.title} fill sizes="200px" />
                    <span className="layout-editor__work-badge">{project.category}</span>
                  </div>
                  <div className="layout-editor__work-meta">
                    <strong>{project.title}</strong>
                    <code>{project.id}</code>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <aside className="layout-editor__card layout-editor__form-panel">
            <div className="layout-editor__export-heading">
              <div>
                <p className="layout-editor__eyebrow">{editingWorkId ? "EDIT WORK" : "NEW WORK"}</p>
                <h2>{editingWorkId ? "作品を編集" : "新規アップロード・登録"}</h2>
              </div>
              {editingWorkId && (
                <button
                  type="button"
                  className="layout-editor__text-button"
                  style={{ marginTop: 0 }}
                  onClick={() => {
                    setEditingWorkId(null);
                    setWorkForm(createEmptyForm("3D"));
                  }}
                >
                  新規モードへ
                </button>
              )}
            </div>

            <form className="layout-editor__form" onSubmit={handleSaveWorkForm}>
              <div
                className={`layout-editor__dropzone${isDraggingFile ? " is-dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileUpload(file);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileUpload(file);
                    e.target.value = "";
                  }}
                />
                {workForm.image ? (
                  <div className="layout-editor__dropzone-preview">
                    <Image src={workForm.image} alt="プレビュー" fill sizes="320px" style={{ objectFit: "contain" }} />
                  </div>
                ) : null}
                <p className="layout-editor__dropzone-text">
                  {uploading
                    ? "アップロード中..."
                    : workForm.image
                      ? "クリックまたはドロップで画像を差し替え"
                      : "ここに画像をドロップ、またはクリックして選択 (PNG / JPG / WebP)"}
                </p>
              </div>

              <label className="layout-editor__field">
                <span>カテゴリー</span>
                <select
                  className="layout-editor__input"
                  value={workForm.category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setWorkForm((prev) => ({
                      ...prev,
                      category: nextCat,
                      tagsText: editingWorkId ? prev.tagsText : (WORK_CATEGORIES.find((c) => c.value === nextCat)?.defaultTags ?? prev.tagsText),
                      autoPlaceOnMain: nextCat !== "Web",
                    }));
                  }}
                >
                  {WORK_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
              </label>

              <label className="layout-editor__field">
                <span>作品ID（ファイル名・識別子：半角英小文字・数字・ハイフン）</span>
                <input
                  type="text"
                  className="layout-editor__input"
                  placeholder="例: sunset-mountain"
                  value={workForm.id}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, id: e.target.value }))}
                  required
                />
              </label>

              <label className="layout-editor__field">
                <span>タイトル</span>
                <input
                  type="text"
                  className="layout-editor__input"
                  placeholder="例: 夕暮れの稜線"
                  value={workForm.title}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />
              </label>

              <label className="layout-editor__field">
                <span>説明文</span>
                <textarea
                  className="layout-editor__input"
                  rows={3}
                  placeholder="作品のこだわりや背景を1〜2行で入力"
                  value={workForm.description}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </label>

              <label className="layout-editor__field">
                <span>画像パス</span>
                <input
                  type="text"
                  className="layout-editor__input"
                  placeholder="/works/blender/example.png"
                  value={workForm.image}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, image: e.target.value }))}
                  required
                />
              </label>

              <div className="layout-editor__field">
                <span>追加画像（1作品に複数枚入れられます）</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  {workForm.images.map((imgPath, idx) => (
                    <div key={`${imgPath}-${idx}`} style={{ position: "relative", width: 64, height: 48, border: "1px solid var(--border-subtle)", overflow: "hidden" }}>
                      <Image src={imgPath} alt="" fill sizes="64px" style={{ objectFit: "cover" }} />
                      <button
                        type="button"
                        aria-label="この追加画像を削除"
                        onClick={() => setWorkForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }))}
                        style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, border: 0, background: "rgba(16,17,18,0.85)", color: "#f3eee5", fontSize: 11, cursor: "pointer" }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <input
                    ref={extraFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    hidden
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      for (const file of files) void handleExtraFileUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    className="layout-editor__copy-button"
                    disabled={uploading}
                    onClick={() => extraFileInputRef.current?.click()}
                  >
                    ＋ 画像を追加
                  </button>
                </div>
              </div>

              {workForm.category === "Photography" && (
                <label className="layout-editor__field">
                  <span>撮影設定 (任意)</span>
                  <input
                    type="text"
                    className="layout-editor__input"
                    placeholder="例: ISO 100 · SS 1/400秒 · F8 · 24mm"
                    value={workForm.photoSettings}
                    onChange={(e) => setWorkForm((prev) => ({ ...prev, photoSettings: e.target.value }))}
                  />
                </label>
              )}

              <label className="layout-editor__field">
                <span>外部リンク URL (任意・空欄はリンクなし)</span>
                <input
                  type="url"
                  className="layout-editor__input"
                  placeholder="https://..."
                  value={workForm.link}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, link: e.target.value }))}
                />
              </label>

              <label className="layout-editor__field">
                <span>タグ（カンマ区切り）</span>
                <input
                  type="text"
                  className="layout-editor__input"
                  placeholder="Blender, 3D Art"
                  value={workForm.tagsText}
                  onChange={(e) => setWorkForm((prev) => ({ ...prev, tagsText: e.target.value }))}
                />
                <div className="layout-editor__tag-presets">
                  {PRESET_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        const current = parseTagsInput(workForm.tagsText).map((t) => t.label);
                        if (!current.includes(tag)) {
                          setWorkForm((prev) => ({ ...prev, tagsText: [...current, tag].join(", ") }));
                        }
                      }}
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </label>

              <div className="layout-editor__checkboxes">
                {workForm.category === "3D" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={workForm.blenderTabOnly}
                      onChange={(e) => setWorkForm((prev) => ({ ...prev, blenderTabOnly: e.target.checked }))}
                    />
                    <span>Blenderタブ専用（メインの「すべて」には出さない）</span>
                  </label>
                )}
                {workForm.category === "Photography" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={workForm.photoTabOnly}
                      onChange={(e) => setWorkForm((prev) => ({ ...prev, photoTabOnly: e.target.checked }))}
                    />
                    <span>写真タブ専用（メインの「すべて」には出さない）</span>
                  </label>
                )}
                {workForm.category === "Scratch" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={workForm.scratchTabOnly}
                      onChange={(e) => setWorkForm((prev) => ({ ...prev, scratchTabOnly: e.target.checked }))}
                    />
                    <span>Scratchタブ専用（メインの「すべて」には出さない）</span>
                  </label>
                )}
                {!editingWorkId && workForm.category !== "Web" && !workForm.blenderTabOnly && !workForm.photoTabOnly && !workForm.scratchTabOnly && (
                  <label>
                    <input
                      type="checkbox"
                      checked={workForm.autoPlaceOnMain}
                      onChange={(e) => setWorkForm((prev) => ({ ...prev, autoPlaceOnMain: e.target.checked }))}
                    />
                    <span>追加時にメインキャンバスの空きマスへ自動配置する</span>
                  </label>
                )}
              </div>

              <div className="layout-editor__form-actions">
                <button type="submit" className="layout-editor__button layout-editor__button--primary" disabled={uploading}>
                  {editingWorkId ? "この作品を反映" : "作品一覧へ追加"}
                </button>
                {editingWorkId && (
                  <button
                    type="button"
                    className="layout-editor__button layout-editor__button--danger"
                    onClick={() => handleDeleteWork(editingWorkId)}
                  >
                    作品を削除
                  </button>
                )}
              </div>
            </form>
          </aside>
        </section>
      )}
    </main>
  );
}
