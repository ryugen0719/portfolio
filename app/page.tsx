"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { GridItem, ProjectItem } from "./types";
import { gridLayout, itemsRegistry, projects, socialLinks } from "./data";
import { resolveGridPlacements } from "./grid-layout";
import {
  resolveSubCategoryLayout,
  type GridCategory,
  type GridTile,
  type UserTabLayouts,
} from "./tab-layout";
import { CellContent, ProjectLightbox, ScratchBackgroundObjects } from "./components/InfoBlocks";
import { AMBIENT_PRESETS, AmbientSoundEngine, type AmbientPresetId } from "./ambient-audio";
import TargetCursor from "./components/TargetCursor";
import Aurora from "./components/Aurora";
import {
  beginCanvasPointer,
  endCanvasPointer,
  getAnchoredZoomTransform,
  getPinchZoom,
  moveCanvasPointer,
} from "./canvas-gesture.mjs";

/* ════════════════════════════════════════════
   Grid Generation Logic
   ════════════════════════════════════════════ */
type VisibleCell = {
  key: string;
  item: GridItem;
  x: number;
  y: number;
  w: number;
  h: number;
  scale?: number;
  delayMs: number;
};

const USER_TAB_LAYOUTS_KEY = "portfolio-tab-layouts-v1";
type CategoryTransitionPhase = "idle" | "transitioning";
const GRID_CATEGORIES: { id: GridCategory; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "blender", label: "Blender" },
  { id: "photography", label: "写真" },
  { id: "scratch", label: "Scratch" },
  { id: "links", label: "リンク" },
  { id: "profile", label: "プロフィール" },
];
const COLS = gridLayout.columns;
const resolvedPlacements = resolveGridPlacements(
  gridLayout.placements,
  gridLayout.autoFlow,
  COLS,
  gridLayout.minRows,
);
const ROWS = Math.max(
  gridLayout.minRows,
  ...resolvedPlacements.map((placement) => placement.row + (placement.rowSpan ?? 1)),
);

function buildGridItems(): Array<GridTile | null> {
  const grid: Array<GridTile | null> = Array(COLS * ROWS).fill(null);
  const occupied = new Set<number>();
  const placedIds = new Set<string>();

  for (const placement of resolvedPlacements) {
    const columnSpan = placement.columnSpan ?? 1;
    const rowSpan = placement.rowSpan ?? 1;
    const item = itemsRegistry[placement.itemId ?? placement.id];

    if (!item) throw new Error(`Unknown grid item: ${placement.id}`);
    if (placedIds.has(placement.id)) throw new Error(`Duplicate grid placement: ${placement.id}`);
    if (
      placement.column < 0 || placement.row < 0 ||
      columnSpan < 1 || rowSpan < 1 || placement.column + columnSpan > COLS
    ) {
      throw new Error(`Invalid grid placement: ${placement.id}`);
    }

    for (let row = placement.row; row < placement.row + rowSpan; row++) {
      for (let column = placement.column; column < placement.column + columnSpan; column++) {
        const index = row * COLS + column;
        if (occupied.has(index)) throw new Error(`Grid placement overlaps at ${placement.id}`);
        occupied.add(index);
      }
    }

    grid[placement.row * COLS + placement.column] = { item, columnSpan, rowSpan };
    placedIds.add(placement.id);
  }

  return grid;
}

const gridItems = buildGridItems();

function buildMobileItems(category: GridCategory): GridItem[] {
  const brand = itemsRegistry.brand;
  const profileItems = ["about", "skills", "specs", "apps", "visualizer"]
    .map((id) => itemsRegistry[id])
    .filter((item): item is GridItem => Boolean(item));
  const closingItems = ["iss", "countdown", "deepSpace", "solarWeather", "skyLight", "lifeMatrix", "synthSeq", "quote"]
    .map((id) => itemsRegistry[id])
    .filter((item): item is GridItem => Boolean(item));

  if (category === "blender") {
    return [brand, ...projects.filter((item) => item.tags.some((tag) => tag.label === "Blender"))];
  }
  if (category === "photography") return [brand, ...projects.filter((item) => item.category === "Photography")];
  if (category === "scratch") return [brand, ...projects.filter((item) => item.category === "Scratch")];
  if (category === "links") return [brand, ...projects.filter((item) => item.category === "Web"), ...socialLinks];
  if (category === "profile") return [brand, ...profileItems, ...closingItems];

  const featuredHomeProjects: ProjectItem[] = [];
  const remainingHomeProjects: ProjectItem[] = [];
  const seenProjectIds = new Set<string>();

  for (const placement of resolvedPlacements) {
    const item = itemsRegistry[placement.itemId ?? placement.id];
    if (!item || item.type !== "project" || seenProjectIds.has(item.id)) continue;
    seenProjectIds.add(item.id);
    if ((placement.columnSpan ?? 1) > 1 || (placement.rowSpan ?? 1) > 1) {
      featuredHomeProjects.push(item);
    } else {
      remainingHomeProjects.push(item);
    }
  }

  const aboutItem = itemsRegistry.about;
  const otherProfileItems = ["skills", "specs", "apps", "visualizer"]
    .map((id) => itemsRegistry[id])
    .filter((item): item is GridItem => Boolean(item));

  return [
    brand,
    ...(aboutItem ? [aboutItem] : []),
    ...featuredHomeProjects,
    ...otherProfileItems,
    ...remainingHomeProjects,
    ...socialLinks,
    ...closingItems,
  ];
}

function buildFilteredGrid(category: GridCategory, userLayouts?: UserTabLayouts) {
  if (category === "all") return { items: gridItems, rows: ROWS, columns: COLS, contentRows: ROWS };

  const savedLayout = userLayouts?.[category] ?? gridLayout.tabs[category];
  const resolved = resolveSubCategoryLayout({
    category,
    mainColumns: COLS,
    mainMinRows: gridLayout.minRows,
    mainPlacements: resolvedPlacements,
    registry: itemsRegistry,
    allProjects: projects,
    savedLayout,
  });

  return {
    items: resolved.items,
    rows: resolved.rows,
    columns: resolved.columns,
    contentRows: resolved.rows,
  };
}

const MOBILE_CATEGORY_COUNTS = Object.fromEntries(
  GRID_CATEGORIES.map(({ id }) => [id, buildMobileItems(id).length]),
) as Record<GridCategory, number>;

const CELL_W = 360;
const CELL_H = 290;
const GAP = 16;
const STEP_X = CELL_W + GAP;
const STEP_Y = CELL_H + GAP;
const CONTENT_W = COLS * STEP_X;
const CONTENT_H = ROWS * STEP_Y;
const FRICTION = 0.94;
const DRAG_FRICTION = 0.975;
const MOBILE_DRAG_FRICTION = 0.975;
const WHEEL_FRICTION = 0.965;
const WHEEL_SPEED = 1.2;
const DEFAULT_CANVAS_ZOOM = 0.9;
const MIN_CANVAS_ZOOM = 0.55;
const MAX_CANVAS_ZOOM = 1.75;
const WHEEL_ZOOM_SPEED = 0.002;
const CATEGORY_TRANSITION_MS = 1040;

function getBrandCameraTarget(viewportWidth: number, viewportHeight: number) {
  const placement = gridLayout.placements.find(({ id }) => id === "brand");
  if (!placement) {
    return {
      x: (CONTENT_W - viewportWidth) / 2,
      y: (CONTENT_H - viewportHeight) / 2,
    };
  }

  const columnSpan = placement.columnSpan ?? 1;
  const rowSpan = placement.rowSpan ?? 1;
  const brandWidth = CELL_W * columnSpan + GAP * (columnSpan - 1);
  const brandHeight = CELL_H * rowSpan + GAP * (rowSpan - 1);

  return {
    x: placement.column * STEP_X + brandWidth / 2 - viewportWidth / 2,
    y: placement.row * STEP_Y + brandHeight / 2 - viewportHeight / 2,
  };
}

/* ════════════════════════════════════════════
   Helpers
   ════════════════════════════════════════════ */
function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

const TARGET_CURSOR_SELECTOR = [
  ".cell-project",
  ".cell-social-link",
  ".audio-visualizer",
  ".canvas-filter__button",
  ".canvas-control-btn",
  ".canvas-control-btn--warp",
  ".ambient-audio",
  ".ambient-preset-btn",
  ".project-lightbox__nav",
  ".project-lightbox__close",
  ".project-lightbox__expand-btn",
  ".project-lightbox__thumb",
  ".project-lightbox__external",
].join(", ");

type Daypart = "morning" | "day" | "evening" | "night";

function getDaypartInfo(hour: number): { id: Daypart; greeting: string } {
  if (hour >= 5 && hour < 11) return { id: "morning", greeting: "GOOD MORNING" };
  if (hour >= 11 && hour < 17) return { id: "day", greeting: "GOOD AFTERNOON" };
  if (hour >= 17 && hour < 21) return { id: "evening", greeting: "GOOD EVENING" };
  return { id: "night", greeting: "LATE NIGHT STUDIO" };
}

const AURORA_SECRET_TAPS = 5;
const AURORA_TAP_WINDOW_MS = 2200;

const AURORA_PALETTES: Record<Daypart, string[]> = {
  morning: ["#f2b880", "#ffd59a", "#7ad9b8", "#5ea9d6", "#9a82d6"],
  day: ["#4fd1c5", "#6be6c8", "#e8c47a", "#7aa7e0", "#8c7ae6"],
  evening: ["#e87d6b", "#f2a66b", "#e8c87a", "#a974cf", "#5d9bd5"],
  night: ["#2ee6a6", "#35c9e0", "#7c6ef0", "#c96ad8", "#4ae290"],
};

const WALK_MILESTONES = [
  { meters: 15, text: "15m 探索 — ギャラリー散歩中" },
  { meters: 50, text: "50m 探索 — だいぶ奥まで来ました" },
  { meters: 100, text: "100m 探索 — 無限キャンバスの旅人" },
] as const;

const SPARK_COLORS = ["#f6cf78", "#7ed6df", "#ff9eb5", "#9be29b", "#f9f3e7"] as const;

/* ════════════════════════════════════════════
   Main Component
   ════════════════════════════════════════════ */
export default function PortfolioPage() {
  /* ── State ── */
  const mounted = useSyncExternalStore(() => () => { }, () => true, () => false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(false);
  const [gridWindow, setGridWindow] = useState({ startCol: -2, endCol: 8, startRow: -2, endRow: 6 });
  const [zoomPercent, setZoomPercent] = useState(100);
  const [isDragging, setIsDragging] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [ambientPreset, setAmbientPreset] = useState<AmbientPresetId>("gallery-mist");
  const [audioAnalyser, setAudioAnalyser] = useState<AnalyserNode | null>(null);
  const [activeCategory, setActiveCategory] = useState<GridCategory>("all");
  const [userTabLayouts, setUserTabLayouts] = useState<UserTabLayouts>({});
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showMobileList, setShowMobileList] = useState(false);
  const [displayCategory, setDisplayCategory] = useState<GridCategory>("all");
  const [outgoingCells, setOutgoingCells] = useState<VisibleCell[] | null>(null);
  const [categoryTransitionPhase, setCategoryTransitionPhase] = useState<CategoryTransitionPhase>("idle");
  const [categoryTransitionRun, setCategoryTransitionRun] = useState(0);
  const [vpSize, setVpSize] = useState({ w: 1920, h: 1080 });
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [activeProjectOrigin, setActiveProjectOrigin] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [lightboxClosing, setLightboxClosing] = useState(false);
  const lightboxCloseTimerRef = useRef<number | null>(null);
  const [starfallActive, setStarfallActive] = useState(false);
  const [starfallRun, setStarfallRun] = useState(0);
  const starfallTimerRef = useRef<number | null>(null);
  const [daypartInfo, setDaypartInfo] = useState<{ id: Daypart; greeting: string } | null>(null);
  const [auroraEnabled, setAuroraEnabled] = useState(false);
  const [warpedProjectId, setWarpedProjectId] = useState<string | null>(null);
  const [galleryToast, setGalleryToast] = useState<string | null>(null);
  const auroraTapCountRef = useRef(0);
  const auroraTapTimerRef = useRef<number | null>(null);
  const visibleCellsRef = useRef<VisibleCell[]>([]);
  const pendingCategoryRef = useRef<GridCategory>("all");
  const filteredGrid = useMemo(() => buildFilteredGrid(displayCategory, userTabLayouts), [displayCategory, userTabLayouts]);
  const gridCategoryCounts = useMemo(
    () =>
      Object.fromEntries(
        GRID_CATEGORIES.map(({ id }) => [
          id,
          buildFilteredGrid(id, userTabLayouts).items.filter((tile) => tile !== null && tile.item.type !== "scratchBlock").length,
        ]),
      ) as Record<GridCategory, number>,
    [userTabLayouts],
  );
  const mobileItems = useMemo(() => buildMobileItems(displayCategory), [displayCategory]);
  const isMobile = isMobileViewport && showMobileList;

  useEffect(() => {
    const loadSavedLayouts = () => {
      try {
        const saved = window.localStorage.getItem(USER_TAB_LAYOUTS_KEY);
        setUserTabLayouts(saved ? JSON.parse(saved) as UserTabLayouts : {});
      } catch {
        setUserTabLayouts({});
      }
    };
    loadSavedLayouts();
    window.addEventListener("portfolio-layout-saved", loadSavedLayouts);
    window.addEventListener("storage", loadSavedLayouts);
    return () => {
      window.removeEventListener("portfolio-layout-saved", loadSavedLayouts);
      window.removeEventListener("storage", loadSavedLayouts);
    };
  }, []);

  useEffect(() => {
    const canvasMode = isMobileViewport && !showMobileList;
    document.body.classList.toggle("canvas-mode", canvasMode);
    document.documentElement.classList.toggle("canvas-mode", canvasMode);
    return () => {
      document.body.classList.remove("canvas-mode");
      document.documentElement.classList.remove("canvas-mode");
    };
  }, [isMobileViewport, showMobileList]);

  useEffect(() => {
    const currentMode = showMobileList ? "list" : "canvas";
    if (previousDisplayModeRef.current === currentMode) return;
    previousDisplayModeRef.current = currentMode;
    window.requestAnimationFrame(() => {
      if (showMobileList) mobileCanvasModeButtonRef.current?.focus();
      else mobileListModeButtonRef.current?.focus();
    });
  }, [showMobileList]);

  /* ── Refs ── */
  const canvasRef = useRef<HTMLDivElement>(null);
  const worldLayerRef = useRef<HTMLDivElement>(null);
  const gridTexRef = useRef<HTMLDivElement>(null);
  const particlesLayerRef = useRef<HTMLDivElement>(null);
  const gridWindowRef = useRef({ startCol: -2, endCol: 8, startRow: -2, endRow: 6 });
  const zoomPercentRef = useRef(100);
  const vpSizeRef = useRef({ w: 1920, h: 1080 });
  const cameraRef = useRef({ x: 0, y: 0 });
  const categoryTransitionTimerRef = useRef<number | null>(null);
  const velRef = useRef({ x: 0, y: 0 });
  const momentumFrictionRef = useRef(FRICTION);
  const activePointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef({
    mode: "idle" as "idle" | "pan" | "pinch",
    pointerId: null as number | null,
    startPointer: { x: 0, y: 0 },
    startCamera: { x: 0, y: 0 },
    startZoom: 1,
    startDistance: 1,
    startCenter: { x: 0, y: 0 },
    hadPinch: false,
  });
  const zoomRef = useRef(DEFAULT_CANVAS_ZOOM);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const focusReturnRef = useRef<HTMLButtonElement | null>(null);
  const mobileResultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const mobileCanvasModeButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileListModeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousDisplayModeRef = useRef("canvas");
  const ambientEngineRef = useRef<AmbientSoundEngine | null>(null);
  const uiSoundRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastMouseRef = useRef({ x: 0, y: 0, t: 0 });
  const hasScrolledRef = useRef(false);
  const brandTapRef = useRef({ count: 0, lastAt: 0 });
  const telemetryRef = useRef<HTMLSpanElement>(null);
  const sparkLayerRef = useRef<HTMLDivElement>(null);
  const filterTrackRef = useRef<HTMLDivElement>(null);
  const filterIndicatorRef = useRef<HTMLSpanElement>(null);
  const lastCameraPosRef = useRef<{ x: number; y: number } | null>(null);
  const walkedPxRef = useRef(0);
  const triggeredMilestonesRef = useRef<Set<number>>(new Set());
  const lastWarpedIdRef = useRef<string | null>(null);
  const warpTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showGalleryToast = useCallback((message: string, durationMs = 2500) => {
    setGalleryToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setGalleryToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  // Zero-rerender GPU transform update: moves the entire world layer in one composite op
  // and only triggers React state when the visible grid window or zoom % actually changes.
  const syncCameraState = useCallback(() => {
    const cam = cameraRef.current;
    const z = zoomRef.current;

    if (worldLayerRef.current) {
      worldLayerRef.current.style.transform = `translate3d(${(-cam.x * z).toFixed(2)}px, ${(-cam.y * z).toFixed(2)}px, 0) scale(${z})`;
    }

    const farX = `${(-cam.x * z * 0.08).toFixed(1)}px`;
    const farY = `${(-cam.y * z * 0.08).toFixed(1)}px`;
    if (gridTexRef.current) {
      gridTexRef.current.style.setProperty("--particle-far-x", farX);
      gridTexRef.current.style.setProperty("--particle-far-y", farY);
    }
    if (particlesLayerRef.current) {
      particlesLayerRef.current.style.setProperty("--particle-far-x", farX);
      particlesLayerRef.current.style.setProperty("--particle-far-y", farY);
      particlesLayerRef.current.style.setProperty("--particle-mid-x", `${(-cam.x * z * 0.35).toFixed(1)}px`);
      particlesLayerRef.current.style.setProperty("--particle-mid-y", `${(-cam.y * z * 0.35).toFixed(1)}px`);
      particlesLayerRef.current.style.setProperty("--particle-near-x", `${(-cam.x * z * 0.85).toFixed(1)}px`);
      particlesLayerRef.current.style.setProperty("--particle-near-y", `${(-cam.y * z * 0.85).toFixed(1)}px`);
    }

    const lastPos = lastCameraPosRef.current;
    if (lastPos) {
      const dist = Math.hypot(cam.x - lastPos.x, cam.y - lastPos.y);
      if (dist > 0.2 && dist < 3000) {
        walkedPxRef.current += dist;
      }
    }
    lastCameraPosRef.current = { x: cam.x, y: cam.y };

    const meters = walkedPxRef.current / 220;
    if (telemetryRef.current) {
      const rx = Math.round(cam.x / 20);
      const ry = Math.round(cam.y / 20);
      const sx = `${rx >= 0 ? "+" : "-"}${String(Math.abs(rx)).padStart(3, "0")}`;
      const sy = `${ry >= 0 ? "+" : "-"}${String(Math.abs(ry)).padStart(3, "0")}`;
      telemetryRef.current.textContent = `POS ${sx}, ${sy}  ·  ${meters.toFixed(1)}m`;
    }
    for (const m of WALK_MILESTONES) {
      if (meters >= m.meters && !triggeredMilestonesRef.current.has(m.meters)) {
        triggeredMilestonesRef.current.add(m.meters);
        showGalleryToast(m.text, 3000);
      }
    }

    const nextZoomPercent = Math.round(z * 100);
    if (nextZoomPercent !== zoomPercentRef.current) {
      zoomPercentRef.current = nextZoomPercent;
      setZoomPercent(nextZoomPercent);
    }

    const vp = vpSizeRef.current;
    const worldW = vp.w / z;
    const worldH = vp.h / z;
    const buffer = 1;
    const startCol = Math.floor(cam.x / STEP_X) - buffer;
    const endCol = Math.ceil((cam.x + worldW) / STEP_X) + buffer;
    const startRow = Math.floor(cam.y / STEP_Y) - buffer;
    const endRow = Math.ceil((cam.y + worldH) / STEP_Y) + buffer;
    const prev = gridWindowRef.current;
    if (
      startCol !== prev.startCol ||
      endCol !== prev.endCol ||
      startRow !== prev.startRow ||
      endRow !== prev.endRow
    ) {
      const next = { startCol, endCol, startRow, endRow };
      gridWindowRef.current = next;
      setGridWindow(next);
    }
  }, [showGalleryToast]);

  useEffect(() => {
    if (!mounted) return;
    const applyDaypart = () => {
      const info = getDaypartInfo(new Date().getHours());
      document.body.dataset.daypart = info.id;
      setDaypartInfo((prev) => (prev?.id === info.id ? prev : info));
    };
    const rafId = window.requestAnimationFrame(applyDaypart);
    const intervalId = window.setInterval(applyDaypart, 60_000);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
      delete document.body.dataset.daypart;
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted || isMobile) return;
    let cancelled = false;
    const syncIndicator = (immediate: boolean) => {
      if (cancelled) return;
      const track = filterTrackRef.current;
      const indicator = filterIndicatorRef.current;
      if (!track || !indicator) return;
      const activeBtn = track.querySelector<HTMLButtonElement>(".canvas-filter__button.is-active");
      if (!activeBtn) {
        indicator.style.opacity = "0";
        return;
      }
      const isInitial = indicator.dataset.ready !== "1";
      if (immediate || isInitial) {
        indicator.style.transition = "none";
      }
      indicator.style.width = `${activeBtn.offsetWidth}px`;
      indicator.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
      indicator.style.opacity = "1";
      if (immediate || isInitial) {
        void indicator.offsetWidth;
        indicator.style.transition = "";
        indicator.dataset.ready = "1";
      } else {
        const nav = track.parentElement;
        if (nav && nav.scrollWidth > nav.clientWidth + 2) {
          activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
      }
    };
    const rafId = window.requestAnimationFrame(() => syncIndicator(false));
    const onResize = () => syncIndicator(true);
    window.addEventListener("resize", onResize, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && filterTrackRef.current) {
      resizeObserver = new ResizeObserver(() => syncIndicator(true));
      resizeObserver.observe(filterTrackRef.current);
    }
    void document.fonts?.ready.then(() => syncIndicator(true));
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
    };
  }, [mounted, isMobile, activeCategory, isMobileViewport, userTabLayouts]);

  useEffect(() => {
    if (!mounted) return;
    let downPos: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      downPos = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!downPos) return;
      const moved = Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y);
      downPos = null;
      if (moved >= 6) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const layer = sparkLayerRef.current;
      if (!layer) return;

      const ringColor = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
      const ring = document.createElement("span");
      ring.className = "click-spark-ring";
      ring.style.left = `${event.clientX}px`;
      ring.style.top = `${event.clientY}px`;
      ring.style.setProperty("--spark-color", ringColor);
      ring.addEventListener("animationend", () => ring.remove(), { once: true });
      layer.appendChild(ring);

      const count = 7;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const dist = 20 + Math.random() * 24;
        const size = 3 + Math.random() * 2.5;
        const color = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
        const dot = document.createElement("span");
        dot.className = "click-spark";
        dot.style.left = `${event.clientX}px`;
        dot.style.top = `${event.clientY}px`;
        dot.style.width = `${size.toFixed(1)}px`;
        dot.style.height = `${size.toFixed(1)}px`;
        dot.style.setProperty("--sx", `${(Math.cos(angle) * dist).toFixed(1)}px`);
        dot.style.setProperty("--sy", `${(Math.sin(angle) * dist).toFixed(1)}px`);
        dot.style.setProperty("--spark-color", color);
        dot.addEventListener("animationend", () => dot.remove(), { once: true });
        layer.appendChild(dot);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [mounted]);

  useEffect(() => {
    vpSizeRef.current = vpSize;
    cameraRef.current = getBrandCameraTarget(vpSize.w / zoomRef.current, vpSize.h / zoomRef.current);
    syncCameraState();
  }, [displayCategory, syncCameraState, vpSize]);

  /* ── Mount ── */
  useEffect(() => {
    const update = () => {
      setVpSize({ w: window.innerWidth, h: window.innerHeight });
      setIsMobileViewport(window.matchMedia("(max-width: 767px)").matches);
    };
    update();
    // Center the brand tile on the viewport when the site opens.
    cameraRef.current = getBrandCameraTarget(window.innerWidth / zoomRef.current, window.innerHeight / zoomRef.current);
    syncCameraState();
    window.addEventListener("resize", update);

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem("portfolio-intro-seen") === "1";
    } catch {
      alreadySeen = false;
    }

    const loadingTimer = setTimeout(() => {
      setIsLoaded(true);
      try {
        window.sessionStorage.setItem("portfolio-intro-seen", "1");
      } catch {
        // Ignore storage errors in restricted browsing modes.
      }
    }, alreadySeen ? 0 : 650);

    // Pause ambient animations when the tab is hidden to save CPU/GPU.
    const onVisibilityChange = () => {
      document.body.classList.toggle("is-page-hidden", document.hidden);
      setIsPageHidden(document.hidden);
    };
    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.body.classList.remove("is-page-hidden");
      window.removeEventListener("resize", update);
      clearTimeout(loadingTimer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      ambientEngineRef.current?.dispose();
      ambientEngineRef.current = null;
      if (categoryTransitionTimerRef.current !== null) window.clearTimeout(categoryTransitionTimerRef.current);
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
      if (lightboxCloseTimerRef.current !== null) {
        window.clearTimeout(lightboxCloseTimerRef.current);
      }
      if (warpTimerRef.current !== null) {
        window.clearTimeout(warpTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (auroraTapTimerRef.current !== null) {
        window.clearTimeout(auroraTapTimerRef.current);
      }
    };
  }, [syncCameraState]);

  const closeProject = useCallback(() => {
    if (!activeProject || lightboxClosing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setActiveProject(null);
      setActiveProjectOrigin(null);
      setLightboxClosing(false);
      return;
    }
    setLightboxClosing(true);
    if (lightboxCloseTimerRef.current !== null) window.clearTimeout(lightboxCloseTimerRef.current);
    lightboxCloseTimerRef.current = window.setTimeout(() => {
      setActiveProject(null);
      setActiveProjectOrigin(null);
      setLightboxClosing(false);
      lightboxCloseTimerRef.current = null;
    }, 260);
  }, [activeProject, lightboxClosing]);

  useEffect(() => {
    const isOpen = Boolean(activeProject) && !lightboxClosing;
    document.body.classList.toggle("lightbox-open", isOpen);
    return () => {
      document.body.classList.remove("lightbox-open");
    };
  }, [activeProject, lightboxClosing]);

  useEffect(() => {
    if (!activeProject) {
      if (focusReturnRef.current?.isConnected) focusReturnRef.current.focus();
      focusReturnRef.current = null;
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeProject();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activeProject, closeProject]);

  useEffect(() => {
    let typedKeys = "";
    const reveal = () => {
      setActiveProject(null);
      setStarfallActive(true);
      setStarfallRun((run) => run + 1);
      if (starfallTimerRef.current !== null) window.clearTimeout(starfallTimerRef.current);
      starfallTimerRef.current = window.setTimeout(() => {
        setStarfallActive(false);
        starfallTimerRef.current = null;
      }, 8500);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStarfallActive(false);
        if (starfallTimerRef.current !== null) window.clearTimeout(starfallTimerRef.current);
        starfallTimerRef.current = null;
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
      typedKeys = `${typedKeys}${event.key.toLowerCase()}`.slice(-6);
      if (typedKeys === "ryugen") {
        typedKeys = "";
        reveal();
      }
    };
    const onBrandClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".brand-cell__copy h1")) return;
      const now = Date.now();
      const tap = brandTapRef.current;
      tap.count = now - tap.lastAt < 650 ? tap.count + 1 : 1;
      tap.lastAt = now;
      if (tap.count >= 5) {
        tap.count = 0;
        reveal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("click", onBrandClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("click", onBrandClick);
      if (starfallTimerRef.current !== null) window.clearTimeout(starfallTimerRef.current);
    };
  }, []);

  const playUiSound = useCallback(() => {
    if (isDraggingRef.current || dragMovedRef.current || suppressClickRef.current) return;
    const audio = uiSoundRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.volume = 0.14;
    void audio.play().catch(() => undefined);
  }, []);

  const selectProject = useCallback((project: ProjectItem, trigger: HTMLButtonElement) => {
    playUiSound();
    if (lightboxCloseTimerRef.current !== null) {
      window.clearTimeout(lightboxCloseTimerRef.current);
      lightboxCloseTimerRef.current = null;
    }
    const rect = trigger.getBoundingClientRect();
    focusReturnRef.current = trigger;
    setLightboxClosing(false);
    setActiveProjectOrigin({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
    setActiveProject(project);
  }, [playUiSound]);

  const getAmbientEngine = useCallback(() => {
    if (!ambientEngineRef.current) {
      ambientEngineRef.current = new AmbientSoundEngine();
    }
    return ambientEngineRef.current;
  }, []);

  const toggleAmbientAudio = useCallback(async () => {
    const engine = getAmbientEngine();
    if (soundEnabled) {
      engine.stop();
      setSoundEnabled(false);
      return;
    }
    engine.setPreset(ambientPreset);
    const ok = await engine.start(activeProject ? 0.12 : 0.24);
    setAudioAnalyser(engine.getAnalyser());
    setSoundEnabled(ok);
  }, [activeProject, ambientPreset, getAmbientEngine, soundEnabled]);

  const cycleAmbientPreset = useCallback(async () => {
    const currentIndex = AMBIENT_PRESETS.findIndex((p) => p.id === ambientPreset);
    const next = AMBIENT_PRESETS[(currentIndex + 1) % AMBIENT_PRESETS.length];
    setAmbientPreset(next.id);
    const engine = getAmbientEngine();
    engine.setPreset(next.id);
    if (!soundEnabled) {
      const ok = await engine.start(activeProject ? 0.12 : 0.24);
      setAudioAnalyser(engine.getAnalyser());
      setSoundEnabled(ok);
    }
  }, [activeProject, ambientPreset, getAmbientEngine, soundEnabled]);

  const selectAmbientPreset = useCallback(async (presetId: AmbientPresetId) => {
    setAmbientPreset(presetId);
    const engine = getAmbientEngine();
    engine.setPreset(presetId);
    if (!soundEnabled) {
      const ok = await engine.start(activeProject ? 0.12 : 0.24);
      setAudioAnalyser(engine.getAnalyser());
      setSoundEnabled(ok);
    }
  }, [activeProject, getAmbientEngine, soundEnabled]);

  useEffect(() => {
    if (!mounted) return;
    const engine = getAmbientEngine();
    engine.setPreset("gallery-mist");
    let cancelled = false;
    void engine.start(0.24).then((started) => {
      if (cancelled) {
        engine.stop();
        return;
      }
      if (started) {
        setAudioAnalyser(engine.getAnalyser());
        setSoundEnabled(true);
      } else {
        setSoundEnabled(false);
      }
    });

    return () => {
      cancelled = true;
      engine.stop();
    };
  }, [getAmbientEngine, mounted]);

  useEffect(() => {
    if (!soundEnabled) return;
    ambientEngineRef.current?.setVolume(activeProject ? 0.12 : 0.24, activeProject ? 0.9 : 1.8);
  }, [activeProject, soundEnabled]);

  const selectCategory = useCallback((category: GridCategory) => {
    if (category === activeCategory) return;
    playUiSound();
    setActiveCategory(category);
    pendingCategoryRef.current = category;
    if (categoryTransitionTimerRef.current !== null) window.clearTimeout(categoryTransitionTimerRef.current);
    if (isMobile) {
      setDisplayCategory(category);
      setOutgoingCells(null);
      setCategoryTransitionPhase("idle");
      categoryTransitionTimerRef.current = null;
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      window.requestAnimationFrame(() => mobileResultsHeadingRef.current?.focus());
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      zoomRef.current = DEFAULT_CANVAS_ZOOM;
      setDisplayCategory(category);
      setOutgoingCells(null);
      setCategoryTransitionPhase("idle");
      categoryTransitionTimerRef.current = null;
      return;
    }

    // Simultaneous cross-fade with radial stagger from viewport center (no blank black gap).
    const camNow = cameraRef.current;
    const zoomNow = zoomRef.current;
    setOutgoingCells(
      visibleCellsRef.current.map((cell) => ({
        ...cell,
        x: (cell.x - camNow.x) * zoomNow,
        y: (cell.y - camNow.y) * zoomNow,
        scale: zoomNow,
      })),
    );
    zoomRef.current = DEFAULT_CANVAS_ZOOM;
    setDisplayCategory(category);
    setCategoryTransitionPhase("transitioning");
    setCategoryTransitionRun((run) => run + 1);
    categoryTransitionTimerRef.current = window.setTimeout(() => {
      setOutgoingCells(null);
      setCategoryTransitionPhase("idle");
      categoryTransitionTimerRef.current = null;
    }, CATEGORY_TRANSITION_MS);
  }, [activeCategory, isMobile, playUiSound]);

  /* ── Momentum animation ── */
  const startMomentum = useCallback((friction: number) => {
    momentumFrictionRef.current = friction;
    if (rafRef.current !== null) return;

    const animate = () => {
      velRef.current.x *= momentumFrictionRef.current;
      velRef.current.y *= momentumFrictionRef.current;

      if (
        Math.abs(velRef.current.x) < 0.25 &&
        Math.abs(velRef.current.y) < 0.25
      ) {
        velRef.current = { x: 0, y: 0 };
        rafRef.current = null;
        syncCameraState();
        return;
      }

      cameraRef.current.x -= velRef.current.x;
      cameraRef.current.y -= velRef.current.y;
      syncCameraState();
      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
  }, [syncCameraState]);

  /* ── Wheel ── */
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) {
        const rect = canvasRef.current?.getBoundingClientRect();
        const originX = e.clientX - (rect?.left ?? 0);
        const originY = e.clientY - (rect?.top ?? 0);
        const oldZoom = zoomRef.current;
        const transform = getAnchoredZoomTransform({
          camera: cameraRef.current,
          startZoom: oldZoom,
          requestedZoom: oldZoom * Math.exp(-e.deltaY * WHEEL_ZOOM_SPEED),
          startAnchor: { x: originX, y: originY },
          nextAnchor: { x: originX, y: originY },
          viewportOrigin: { x: 0, y: 0 },
          minZoom: MIN_CANVAS_ZOOM,
          maxZoom: MAX_CANVAS_ZOOM,
        });
        zoomRef.current = transform.zoom;
        cameraRef.current = transform.camera;
        syncCameraState();
        return;
      }
      const dx = (e.deltaX || (e.shiftKey ? e.deltaY : 0)) * WHEEL_SPEED;
      const dy = (e.shiftKey ? 0 : e.deltaY) * WHEEL_SPEED;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        cameraRef.current.x += dx / zoomRef.current;
        cameraRef.current.y += dy / zoomRef.current;
        syncCameraState();
      } else {
        const wheelInertia = 0.16;
        velRef.current.x -= (dx / zoomRef.current) * wheelInertia;
        velRef.current.y -= (dy / zoomRef.current) * wheelInertia;
        startMomentum(WHEEL_FRICTION);
      }

      if (!hasScrolledRef.current) {
        hasScrolledRef.current = true;
        setHintVisible(false);
      }
    },
    [startMomentum, syncCameraState],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  /* ── Drag handlers ── */
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const point = { x: e.clientX, y: e.clientY };
      const gestureStart = beginCanvasPointer(
        activePointersRef.current,
        gestureRef.current,
        e.pointerId,
        point,
        cameraRef.current,
        zoomRef.current,
      );
      activePointersRef.current = gestureStart.pointers;
      gestureRef.current = gestureStart.gesture;
      isDraggingRef.current = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      velRef.current = { x: 0, y: 0 };

      if (gestureStart.mode === "pan") {
        dragMovedRef.current = false;
        suppressClickRef.current = false;
        if (suppressClickTimerRef.current !== null) {
          window.clearTimeout(suppressClickTimerRef.current);
          suppressClickTimerRef.current = null;
        }
        lastMouseRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      } else if (gestureStart.mode === "pinch") {
        dragMovedRef.current = true;
        setIsDragging(true);
      }

      if (!hasScrolledRef.current) {
        hasScrolledRef.current = true;
        setHintVisible(false);
      }
    },
    [],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const pointers = moveCanvasPointer(activePointersRef.current, e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pointers) return;
    activePointersRef.current = pointers;
    const gesture = gestureRef.current;

    if (gesture.mode === "pinch" && pointers.size >= 2) {
      const [first, second] = Array.from(pointers.values());
      const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      const rect = canvasRef.current?.getBoundingClientRect();
      const left = rect?.left ?? 0;
      const top = rect?.top ?? 0;
      if (Math.abs(distance - gesture.startDistance) > 2 || Math.hypot(center.x - gesture.startCenter.x, center.y - gesture.startCenter.y) > 2) {
        dragMovedRef.current = true;
        setIsDragging(true);
      }
      const nextZoom = getPinchZoom(gesture.startZoom, gesture.startDistance, distance, MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM);
      const transform = getAnchoredZoomTransform({
        camera: gesture.startCamera,
        startZoom: gesture.startZoom,
        requestedZoom: nextZoom,
        startAnchor: gesture.startCenter,
        nextAnchor: center,
        viewportOrigin: { x: left, y: top },
        minZoom: MIN_CANVAS_ZOOM,
        maxZoom: MAX_CANVAS_ZOOM,
      });
      zoomRef.current = transform.zoom;
      cameraRef.current = transform.camera;
      velRef.current = { x: 0, y: 0 };
      syncCameraState();
      return;
    }

    if (gesture.mode !== "pan" || gesture.pointerId !== e.pointerId) return;
    const dx = e.clientX - gesture.startPointer.x;
    const dy = e.clientY - gesture.startPointer.y;
    if (Math.hypot(dx, dy) > 6) {
      dragMovedRef.current = true;
      setIsDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    cameraRef.current.x = gesture.startCamera.x - dx / gesture.startZoom;
    cameraRef.current.y = gesture.startCamera.y - dy / gesture.startZoom;

    const now = Date.now();
    const dt = Math.max(1, now - lastMouseRef.current.t);
    velRef.current = {
      x: (e.clientX - lastMouseRef.current.x) / dt * 16 / gesture.startZoom,
      y: (e.clientY - lastMouseRef.current.y) / dt * 16 / gesture.startZoom,
    };
    lastMouseRef.current = { x: e.clientX, y: e.clientY, t: now };
    syncCameraState();
  }, [syncCameraState]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    const previousGesture = gestureRef.current;
    const gestureEnd = endCanvasPointer(
      activePointersRef.current,
      previousGesture,
      e.pointerId,
      cameraRef.current,
      zoomRef.current,
    );
    if (gestureEnd.ignored) return;
    activePointersRef.current = gestureEnd.pointers;
    gestureRef.current = gestureEnd.gesture;
    if (gestureEnd.remaining) return;

    const didDrag = dragMovedRef.current;
    const hadPinch = previousGesture.hadPinch;
    isDraggingRef.current = false;
    setIsDragging(false);
    if (didDrag) {
      suppressClickRef.current = true;
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        dragMovedRef.current = false;
        suppressClickTimerRef.current = null;
      }, 250);
      if (!hadPinch) startMomentum(isMobileViewport ? MOBILE_DRAG_FRICTION : DRAG_FRICTION);
    }
  }, [isMobileViewport, startMomentum]);

  const animateCameraTo = useCallback((targetX: number, targetY: number, targetZoom: number) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    velRef.current = { x: 0, y: 0 };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cameraRef.current = { x: targetX, y: targetY };
      zoomRef.current = targetZoom;
      syncCameraState();
      return;
    }
    const startX = cameraRef.current.x;
    const startY = cameraRef.current.y;
    const startZoom = zoomRef.current;
    const duration = 480;
    let startTime = 0;

    const step = (time: number) => {
      if (!startTime) startTime = time;
      const t = Math.min(1, (time - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      cameraRef.current = {
        x: startX + (targetX - startX) * eased,
        y: startY + (targetY - startY) * eased,
      };
      zoomRef.current = startZoom + (targetZoom - startZoom) * eased;
      syncCameraState();
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [syncCameraState]);

  const resetCamera = useCallback(() => {
    playUiSound();
    const target = getBrandCameraTarget(vpSize.w / DEFAULT_CANVAS_ZOOM, vpSize.h / DEFAULT_CANVAS_ZOOM);
    animateCameraTo(target.x, target.y, DEFAULT_CANVAS_ZOOM);
  }, [animateCameraTo, playUiSound, vpSize.h, vpSize.w]);

  const resetZoom = useCallback(() => {
    playUiSound();
    const transform = getAnchoredZoomTransform({
      camera: cameraRef.current,
      startZoom: zoomRef.current,
      requestedZoom: DEFAULT_CANVAS_ZOOM,
      startAnchor: { x: vpSize.w / 2, y: vpSize.h / 2 },
      nextAnchor: { x: vpSize.w / 2, y: vpSize.h / 2 },
      viewportOrigin: { x: 0, y: 0 },
      minZoom: MIN_CANVAS_ZOOM,
      maxZoom: MAX_CANVAS_ZOOM,
    });
    animateCameraTo(transform.camera.x, transform.camera.y, transform.zoom);
  }, [animateCameraTo, playUiSound, vpSize.h, vpSize.w]);

  const categoryProjects = useMemo(() => {
    const source = isMobile
      ? mobileItems
      : filteredGrid.items.filter((tile): tile is GridTile => Boolean(tile)).map((tile) => tile.item);
    const seen = new Set<string>();
    const list: ProjectItem[] = [];
    for (const item of source) {
      if (item.type === "project" && !seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [filteredGrid.items, isMobile, mobileItems]);

  const activeProjectIndex = activeProject
    ? categoryProjects.findIndex((project) => project.id === activeProject.id)
    : -1;

  const focusCameraOnProject = useCallback((projectId: string) => {
    if (isMobile) return;
    const tileIndex = filteredGrid.items.findIndex(
      (tile) => tile?.item.type === "project" && tile.item.id === projectId,
    );
    if (tileIndex < 0) return;
    const tile = filteredGrid.items[tileIndex];
    if (!tile) return;

    const gridCol = tileIndex % filteredGrid.columns;
    const gridRow = Math.floor(tileIndex / filteredGrid.columns);
    const tileW = CELL_W * tile.columnSpan + GAP * (tile.columnSpan - 1);
    const tileH = CELL_H * tile.rowSpan + GAP * (tile.rowSpan - 1);
    const baseCenterX = gridCol * STEP_X + tileW / 2;
    const baseCenterY = gridRow * STEP_Y + tileH / 2;

    const periodW = Math.max(1, filteredGrid.columns * STEP_X);
    const periodH = Math.max(1, filteredGrid.rows * STEP_Y);
    const z = zoomRef.current;
    const curCenterX = cameraRef.current.x + (vpSize.w / z) / 2;
    const curCenterY = cameraRef.current.y + (vpSize.h / z) / 2;

    // Move to the nearest toroidal copy of the target project so camera travel is always short and smooth.
    const nearestCenterX = baseCenterX + Math.round((curCenterX - baseCenterX) / periodW) * periodW;
    const nearestCenterY = baseCenterY + Math.round((curCenterY - baseCenterY) / periodH) * periodH;
    const targetCamX = nearestCenterX - (vpSize.w / z) / 2;
    const targetCamY = nearestCenterY - (vpSize.h / z) / 2;
    animateCameraTo(targetCamX, targetCamY, z);
  }, [animateCameraTo, filteredGrid.columns, filteredGrid.items, filteredGrid.rows, isMobile, vpSize.h, vpSize.w]);

  const showPrevProject = useCallback(() => {
    if (categoryProjects.length < 2 || activeProjectIndex < 0) return;
    playUiSound();
    const prevIndex = (activeProjectIndex - 1 + categoryProjects.length) % categoryProjects.length;
    const nextProject = categoryProjects[prevIndex];
    setActiveProjectOrigin(null);
    setActiveProject(nextProject);
    focusCameraOnProject(nextProject.id);
  }, [activeProjectIndex, categoryProjects, focusCameraOnProject, playUiSound]);

  const showNextProject = useCallback(() => {
    if (categoryProjects.length < 2 || activeProjectIndex < 0) return;
    playUiSound();
    const nextIndex = (activeProjectIndex + 1) % categoryProjects.length;
    const nextProject = categoryProjects[nextIndex];
    setActiveProjectOrigin(null);
    setActiveProject(nextProject);
    focusCameraOnProject(nextProject.id);
  }, [activeProjectIndex, categoryProjects, focusCameraOnProject, playUiSound]);

  const warpToRandomProject = useCallback(() => {
    if (categoryProjects.length === 0) return;
    const pool = categoryProjects.length > 1
      ? categoryProjects.filter((p) => p.id !== lastWarpedIdRef.current)
      : categoryProjects;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return;

    lastWarpedIdRef.current = picked.id;
    playUiSound();
    ambientEngineRef.current?.playSparkChime();

    if (isMobile) {
      setActiveProjectOrigin(null);
      setActiveProject(picked);
      return;
    }

    focusCameraOnProject(picked.id);
    setWarpedProjectId(picked.id);
    if (warpTimerRef.current !== null) window.clearTimeout(warpTimerRef.current);
    warpTimerRef.current = window.setTimeout(() => {
      setWarpedProjectId(null);
      warpTimerRef.current = null;
    }, 2400);
    showGalleryToast(`WARPED TO — ${picked.title}`, 2600);
  }, [categoryProjects, focusCameraOnProject, isMobile, playUiSound, showGalleryToast]);

  const handleBrandLogoClick = useCallback(() => {
    auroraTapCountRef.current += 1;
    if (auroraTapTimerRef.current !== null) {
      window.clearTimeout(auroraTapTimerRef.current);
    }

    if (auroraTapCountRef.current >= AURORA_SECRET_TAPS) {
      auroraTapCountRef.current = 0;
      auroraTapTimerRef.current = null;
      const next = !auroraEnabled;
      setAuroraEnabled(next);
      playUiSound();
      showGalleryToast(
        next ? "SECRET UNLOCKED — AURORA ON" : "AURORA MODE — OFF",
        next ? 3200 : 2200,
      );
      return;
    }

    auroraTapTimerRef.current = window.setTimeout(() => {
      auroraTapCountRef.current = 0;
      auroraTapTimerRef.current = null;
    }, AURORA_TAP_WINDOW_MS);
  }, [auroraEnabled, playUiSound, showGalleryToast]);

  const toggleAuroraFromCard = useCallback(() => {
    const next = !auroraEnabled;
    setAuroraEnabled(next);
    playUiSound();
    showGalleryToast(next ? "AURORA SYNC — ON" : "AURORA SYNC — OFF", 2400);
  }, [auroraEnabled, playUiSound, showGalleryToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (activeProject || isMobile) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, [contenteditable='true']")) return;
      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        warpToRandomProject();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeProject, isMobile, warpToRandomProject]);

  /* ── Calculate visible cells (only recomputes when crossing cell boundaries) ── */
  const visibleCells = useMemo(() => {
    const cells: VisibleCell[] = [];
    const centerCol = (gridWindow.startCol + gridWindow.endCol) / 2;
    const centerRow = (gridWindow.startRow + gridWindow.endRow) / 2;
    const maxDist = Math.max(1, Math.hypot((gridWindow.endCol - gridWindow.startCol) / 2, (gridWindow.endRow - gridWindow.startRow) / 2));

    for (let row = gridWindow.startRow; row <= gridWindow.endRow; row++) {
      for (let col = gridWindow.startCol; col <= gridWindow.endCol; col++) {
        const wCol = mod(col, filteredGrid.columns);
        const wRow = mod(row, filteredGrid.rows);
        const idx = wRow * filteredGrid.columns + wCol;
        if (idx >= filteredGrid.items.length) continue;

        const tile = filteredGrid.items[idx];
        if (!tile) continue;

        const { item, columnSpan, rowSpan } = tile;
        const w = CELL_W * columnSpan + GAP * (columnSpan - 1);
        const h = CELL_H * rowSpan + GAP * (rowSpan - 1);
        const distFromCenter = Math.hypot(col + columnSpan / 2 - centerCol, row + rowSpan / 2 - centerRow);
        const delayMs = Math.round(Math.min(1, distFromCenter / maxDist) * 180) + 95;

        cells.push({
          key: `${displayCategory}_${col}_${row}`,
          item,
          x: col * STEP_X,
          y: row * STEP_Y,
          w,
          h,
          delayMs,
        });
      }
    }
    return cells;
  }, [displayCategory, filteredGrid.columns, filteredGrid.items, filteredGrid.rows, gridWindow]);

  useEffect(() => {
    visibleCellsRef.current = visibleCells;
  }, [visibleCells]);

  // Re-apply world layer transform whenever the incoming layer remounts (e.g. category switch)
  useEffect(() => {
    syncCameraState();
  }, [categoryTransitionRun, isMobile, mounted, syncCameraState]);

  return (
    <>
      {/* Static semantic summary rendered during SSR for crawlers, screen readers, and web-filtering classifiers */}
      <section className="sr-only" aria-label="Ryugen ポートフォリオ概要">
        <h2>Ryugen — クリエイティブ・ポートフォリオ（3DCG・写真・プログラミング）</h2>
        <p>
          Ryugen（16歳）の公式ポートフォリオサイトです。Blenderを用いた3DCGアート・モデリング作品、
          風景や花を中心とした写真作品、ScratchやPythonによるプログラミング学習の成果、
          および個人開発した実用Webツールを展示しています。
        </p>
        <h3>主な制作カテゴリー</h3>
        <ul>
          <li>Blender 3DCG・モデリング・抽象表現・ライティング作品</li>
          <li>写真作品（風景・自然・建築・スナップ）</li>
          <li>プログラミング学習作品（Scratch・Python / AtCoder）</li>
          <li>Webツール（画像圧縮「suu.」、歴史年表「ChronoNote」、ポモドーロタイマー「PomoBall」、PC壁紙スタジオ「AuraPane」、学習ノート「StudyNote」、読み上げ歴史学習「Typle」※リンクタブ掲載）</li>
        </ul>
        <h3>掲載作品一覧</h3>
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              {project.title}（{project.category}）: {project.description}
            </li>
          ))}
        </ul>
        <h3>外部プロフィール・活動リンク</h3>
        <ul>
          {socialLinks.map((link) => (
            <li key={link.id}>
              <a href={link.url} rel="noopener noreferrer">
                {link.name} ({link.handle})
              </a>
            </li>
          ))}
        </ul>
      </section>

      <TargetCursor
        targetSelector={TARGET_CURSOR_SELECTOR}
        cursorColor="#e9e2d6"
        cursorColorOnTarget="#c6a66b"
        blendMode="normal"
        size={30}
        cornerSize={11}
        thickness={1.75}
        padding={5}
        spinDuration={4.5}
        hoverDuration={0.2}
        parallaxOn
        hideDefaultCursor
      />
      {/* Loading Screen */}
      <div className={`loading-screen ${isLoaded ? "is-hidden" : ""}`}>
        <div className="loading-emblem" aria-hidden="true">
          <Image src="/Logo.jpg" alt="" width={64} height={64} sizes="54px" priority draggable={false} />
        </div>
        <div className="loading-text">RYUGEN</div>
        <div className="loading-bar-container">
          <div className="loading-bar" />
        </div>
      </div>

      {mounted && (
        <>
          {/* Background layers */}
          <div className="canvas-bg" />
          {auroraEnabled && (
            <div className="canvas-aurora" aria-hidden="true">
              <Aurora
                colorStops={AURORA_PALETTES[daypartInfo?.id ?? "day"]}
                amplitude={1.1}
                blend={0.62}
                speed={0.48}
                height={0.52}
                glow={0.68}
                brightness={0.9}
                layers={3}
                opacity={0.56}
                intro
                mouseInteraction={!isMobileViewport}
                paused={isPageHidden || Boolean(activeProject)}
                dpr={1.25}
              />
            </div>
          )}
          <div ref={gridTexRef} className="canvas-grid-tex" />
          <div ref={particlesLayerRef} className="particles-layer" aria-hidden="true">
            <span className="parallax-particles parallax-particles--far" />
            <span className="parallax-particles parallax-particles--mid" />
            <span className="parallax-particles parallax-particles--near" />
            <span className="ambient-meteor" />
          </div>

          <div ref={sparkLayerRef} className="click-spark-layer" aria-hidden="true" />
          {/* Vignette overlay for edge darkening */}
          <div className="vignette" />
          <div className="topbar-shade" aria-hidden="true" />

          {!isMobile && <div className="canvas-label canvas-label--left">
            <span className="brand-mini-mark" aria-hidden="true">
              <Image src="/Logo.jpg" alt="" width={24} height={24} sizes="20px" draggable={false} />
            </span>
            <span className="canvas-label__wordmark">RYUGEN</span>
            <span className="canvas-label__divider">/</span>
            <span className="canvas-label__daydot" aria-hidden="true" />
            <span className="canvas-label__muted">{daypartInfo ? daypartInfo.greeting : "ABOUT ME / CREATIVE WORK"}</span>
          </div>}
          {!isMobile && <div className="canvas-label canvas-label--right">
            <span className="canvas-label__muted">3D / PHOTO / PROGRAMMING</span>
            <span className="canvas-label__rule" />
          </div>}

          {!isMobile && (
            <nav className="canvas-filter" aria-label="作品カテゴリー">
              <span className="canvas-filter__label">VIEW</span>
              <div ref={filterTrackRef} className="canvas-filter__track">
                <span ref={filterIndicatorRef} className="canvas-filter__indicator" aria-hidden="true" />
                {GRID_CATEGORIES.map(({ id, label }) => (
                  <button
                    type="button"
                    key={id}
                    className={`canvas-filter__button${activeCategory === id ? " is-active" : ""}`}
                    aria-pressed={activeCategory === id}
                    onClick={() => selectCategory(id)}
                  >
                    <span className="canvas-filter__text">{label}</span>
                    <span className="canvas-filter__count">{gridCategoryCounts[id].toString().padStart(2, "0")}</span>
                  </button>
                ))}
              </div>
            </nav>
          )}

          <audio
            ref={uiSoundRef}
            className="ambient-audio-source"
            src="/audio/juniorsoundays-ui-sound-56-527824.mp3"
            preload="metadata"
          />
          {!isMobile && (
            <div className="canvas-controls">
              {zoomPercent !== 100 && (
                <button
                  type="button"
                  className="canvas-control-btn"
                  aria-label={`ズームを${Math.round(DEFAULT_CANVAS_ZOOM * 100)}%に戻す`}
                  onClick={resetZoom}
                >
                  {zoomPercent}%
                </button>
              )}
              {process.env.NODE_ENV !== "production" && (
                <Link href="/layout-editor" className="canvas-control-btn" style={{ textDecoration: "none" }}>
                  EDITOR
                </Link>
              )}
              {categoryProjects.length > 0 && (
                <button
                  type="button"
                  className="canvas-control-btn canvas-control-btn--warp"
                  aria-label="ランダムな作品へワープ (R)"
                  title="ランダムな作品へワープ (R)"
                  onClick={warpToRandomProject}
                >
                  <span className="canvas-control-btn__spark" aria-hidden="true">✦</span>
                  <span>WARP</span>
                </button>
              )}
              <button
                type="button"
                className="canvas-control-btn"
                aria-label="中央のRYUGENタイトルへ戻る"
                onClick={resetCamera}
              >
                CENTER
              </button>
              {soundEnabled && (
                <button
                  type="button"
                  className="ambient-preset-btn"
                  aria-label={`BGMプリセットを切替（現在: ${(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label}）`}
                  title={`プリセット切替: ${(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label}`}
                  onClick={cycleAmbientPreset}
                >
                  <span>{(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).shortLabel}</span>
                </button>
              )}
              <button
                type="button"
                className={`ambient-audio${soundEnabled ? " is-playing" : ""}`}
                aria-label={soundEnabled ? "BGMを停止" : "BGMを再生"}
                aria-pressed={soundEnabled}
                onClick={toggleAmbientAudio}
              >
                <span className="ambient-audio__indicator" aria-hidden="true" />
                <span>{soundEnabled ? "SOUND ON" : "SOUND OFF"}</span>
              </button>
            </div>
          )}

          {!isMobile && (
            <div className="canvas-telemetry" aria-hidden="true">
              <span className="canvas-telemetry__dot" />
              <span ref={telemetryRef}>POS +000, +000  ·  0.0m</span>
            </div>
          )}

          {isMobile && (
            <header className="mobile-header">
              <div className="mobile-header__top">
                <div className="mobile-brand-mark">
                  <span className="brand-mini-mark" aria-hidden="true">
                    <Image src="/Logo.jpg" alt="" width={24} height={24} sizes="20px" draggable={false} />
                  </span>
                  <span className="canvas-label__wordmark">RYUGEN</span>
                </div>
                <div className="mobile-audio-group">
                  {soundEnabled && (
                    <button
                      type="button"
                      className="ambient-preset-btn"
                      aria-label={`BGMプリセットを切替（現在: ${(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label}）`}
                      onClick={cycleAmbientPreset}
                    >
                      <span>{(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).shortLabel}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`mobile-audio${soundEnabled ? " is-playing" : ""}`}
                    aria-label={soundEnabled ? "BGMを停止" : "BGMを再生"}
                    aria-pressed={soundEnabled}
                    onClick={toggleAmbientAudio}
                  >
                    <span className="ambient-audio__indicator" aria-hidden="true" />
                    <span>{soundEnabled ? "SOUND ON" : "SOUND OFF"}</span>
                  </button>
                </div>
              </div>
              <div className="mobile-header__modes" aria-label="表示モード">
                {categoryProjects.length > 0 && (
                  <button
                    type="button"
                    className="mobile-view-mode mobile-view-mode--random"
                    aria-label="ランダムな作品を開く"
                    onClick={warpToRandomProject}
                  >
                    <span aria-hidden="true">✦</span>
                    <span>RANDOM</span>
                  </button>
                )}
                <button
                  ref={mobileCanvasModeButtonRef}
                  type="button"
                  className="mobile-view-mode"
                  aria-label="無限キャンバス表示に切り替え"
                  onClick={() => setShowMobileList(false)}
                >
                  <span aria-hidden="true">▱</span>
                  <span>CANVAS</span>
                </button>
              </div>
              <nav className="mobile-filter" aria-label="作品カテゴリー">
                {GRID_CATEGORIES.map(({ id, label }) => (
                  <button
                    type="button"
                    key={id}
                    className={`canvas-filter__button${activeCategory === id ? " is-active" : ""}`}
                    aria-pressed={activeCategory === id}
                    onClick={() => selectCategory(id)}
                  >
                    <span className="canvas-filter__text">{label}</span>
                    <span className="canvas-filter__count">{MOBILE_CATEGORY_COUNTS[id].toString().padStart(2, "0")}</span>
                  </button>
                ))}
              </nav>
            </header>
          )}

          {isMobileViewport && !showMobileList && (
            <button
              ref={mobileListModeButtonRef}
              type="button"
              className="mobile-list-mode-toggle"
              aria-label="一覧表示に切り替え"
              onClick={() => setShowMobileList(true)}
            >
              <span aria-hidden="true">▤</span>
              <span>LIST</span>
            </button>
          )}

          {/* Scroll hint */}
          {!isMobile && <div className={`scroll-hint ${hintVisible ? "" : "hidden"}`}>
            <span className="scroll-hint__arrows">↕ ↔</span>
            {isMobileViewport ? "Drag or pinch to explore" : "Scroll or drag to explore"}
          </div>}

          {/* Canvas */}
          {!isMobile && <div
            ref={canvasRef}
            className={`infinite-canvas${isDragging ? " is-dragging" : ""}${activeProject && !lightboxClosing ? " is-receded" : ""}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onLostPointerCapture={(event) => {
              // Pointer capture can move from a child to this canvas once dragging
              // starts. Ignore the bubbled loss from that child; only end the drag
              // if the canvas itself loses capture.
              if (event.target !== event.currentTarget) return;
              onPointerUp(event);
            }}
            onDragStart={(event) => event.preventDefault()}
            onClickCapture={(event) => {
              if (!suppressClickRef.current) return;
              event.preventDefault();
              event.stopPropagation();
              suppressClickRef.current = false;
              dragMovedRef.current = false;
              if (suppressClickTimerRef.current !== null) {
                window.clearTimeout(suppressClickTimerRef.current);
                suppressClickTimerRef.current = null;
              }
            }}
            id="infinite-canvas"
          >
            {categoryTransitionPhase === "transitioning" && outgoingCells && (
              <div key={`outgoing-${categoryTransitionRun}`} className="cell-layer is-exiting" aria-hidden="true">
                {outgoingCells.map(({ key, item, x, y, w, h, scale = 1 }) => (
                  <div
                    key={key}
                    className={`canvas-cell${item.type === "project" ? " canvas-cell--project" : item.type === "scratchBlock" ? " canvas-cell--scratch-block" : item.type === "socialLink" ? " canvas-cell--social" : item.type === "brand" ? " canvas-cell--brand" : ["about", "specs", "skills", "apps", "visualizer", "spacer", "countdown", "iss", "quote", "stat", "section", "creativeFocus", "journey", "archiveStats", "deepSpace", "solarWeather", "skyLight", "lifeMatrix", "synthSeq"].includes(item.type) ? " canvas-cell--text" : ""}`}
                    style={{
                      width: w,
                      height: h,
                      transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`,
                      transformOrigin: "top left",
                    }}
                  >
                    <div className="canvas-cell__reveal">
                      <CellContent item={item} imageSizes={`${Math.ceil(w)}px`} onProjectSelect={selectProject} audioAnalyser={audioAnalyser} soundEnabled={soundEnabled} audioLabel={(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label.toUpperCase()} onAudioToggle={toggleAmbientAudio} ambientPreset={ambientPreset} onAmbientPresetSelect={selectAmbientPreset} brandVariant={displayCategory} onBrandLogoClick={handleBrandLogoClick} auroraEnabled={auroraEnabled} onAuroraToggle={toggleAuroraFromCard} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div
              ref={worldLayerRef}
              key={`incoming-${categoryTransitionRun}`}
              className={`cell-layer cell-layer--live${categoryTransitionPhase === "transitioning" ? " is-entering" : ""}`}
            >
              {visibleCells.map(({ key, item, x, y, w, h, delayMs }) => (
                <div
                  key={key}
                  className={`canvas-cell${item.type === "project" ? " canvas-cell--project" : item.type === "scratchBlock" ? " canvas-cell--scratch-block" : item.type === "socialLink" ? " canvas-cell--social" : item.type === "brand" ? " canvas-cell--brand" : ["about", "specs", "skills", "apps", "visualizer", "spacer", "countdown", "iss", "quote", "stat", "section", "creativeFocus", "journey", "archiveStats", "deepSpace", "solarWeather", "skyLight", "lifeMatrix", "synthSeq"].includes(item.type) ? " canvas-cell--text" : ""}${item.type === "project" && warpedProjectId === item.id ? " is-warped" : ""}`}
                  style={{
                    width: w,
                    height: h,
                    transform: `translate3d(${x}px, ${y}px, 0)`,
                    "--cell-delay": `${delayMs}ms`,
                  } as CSSProperties}
                >
                  <div className="canvas-cell__reveal">
                    <CellContent
                      item={item}
                      imageSizes={`${Math.ceil(w)}px`}
                      onProjectSelect={selectProject}
                      audioAnalyser={audioAnalyser}
                      soundEnabled={soundEnabled}
                      audioLabel={(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label.toUpperCase()}
                      onAudioToggle={toggleAmbientAudio}
                      ambientPreset={ambientPreset}
                      onAmbientPresetSelect={selectAmbientPreset}
                      brandVariant={displayCategory}
                      onBrandLogoClick={handleBrandLogoClick}
                      auroraEnabled={auroraEnabled}
                      onAuroraToggle={toggleAuroraFromCard}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>}

          {isMobile && (
            <>
              {displayCategory === "scratch" && <ScratchBackgroundObjects />}
              <main className="mobile-main">
              <section className="mobile-results" aria-labelledby="mobile-results-title">
                <div className="mobile-results__heading">
                  <span className="mobile-results__eyebrow">SELECTED VIEW</span>
                  <h2 id="mobile-results-title" ref={mobileResultsHeadingRef} tabIndex={-1}>
                    {GRID_CATEGORIES.find(({ id }) => id === displayCategory)?.label}
                  </h2>
                  <span className="mobile-results__count">
                    {mobileItems.length.toString().padStart(2, "0")}
                  </span>
                </div>
                {mobileItems.length > 1 ? (
                  <div key={displayCategory} className="mobile-grid">
                    {mobileItems.map((item, index) => (
                      <article
                        key={item.type === "project" || item.type === "socialLink" || item.type === "scratchBlock" ? item.id : `${item.type}-${index}`}
                        className={`mobile-card mobile-card--${item.type}`}
                      >
                        <CellContent
                          item={item}
                          imageSizes="(max-width: 479px) calc(100vw - 32px), (max-width: 767px) calc((100vw - 44px) / 2), 310px"
                          onProjectSelect={selectProject}
                          audioAnalyser={audioAnalyser}
                          soundEnabled={soundEnabled}
                          audioLabel={(AMBIENT_PRESETS.find((p) => p.id === ambientPreset) ?? AMBIENT_PRESETS[0]).label.toUpperCase()}
                          onAudioToggle={toggleAmbientAudio}
                          ambientPreset={ambientPreset}
                          onAmbientPresetSelect={selectAmbientPreset}
                          brandVariant={displayCategory}
                          onBrandLogoClick={handleBrandLogoClick}
                          auroraEnabled={auroraEnabled}
                          onAuroraToggle={toggleAuroraFromCard}
                          presentation="list"
                        />
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="mobile-empty-state">表示できるコンテンツはありません。</p>
                )}
              </section>
              <footer className="mobile-footer">RYUGEN <span>·</span> DESIGN / CODE / IMAGE</footer>
            </main>
            </>
          )}
          {galleryToast && (
            <div key={galleryToast} className="gallery-toast" role="status" aria-live="polite">
              <span className="gallery-toast__icon" aria-hidden="true">✦</span>
              <span>{galleryToast}</span>
            </div>
          )}
        </>
      )}
      {activeProject && (
        <ProjectLightbox
          item={activeProject}
          originRect={activeProjectOrigin}
          isClosing={lightboxClosing}
          onClose={closeProject}
          onPrev={categoryProjects.length > 1 ? showPrevProject : undefined}
          onNext={categoryProjects.length > 1 ? showNextProject : undefined}
          positionLabel={
            activeProjectIndex >= 0 && categoryProjects.length > 1
              ? `${String(activeProjectIndex + 1).padStart(2, "0")} / ${String(categoryProjects.length).padStart(2, "0")}`
              : undefined
          }
        />
      )}
      {starfallActive && (
        <div key={starfallRun} className="starfall-overlay" aria-hidden="true">
          {Array.from({ length: 28 }, (_, index) => (
            <span
              key={index}
              className="starfall-meteor"
              style={{
                "--star-x": `${(index * 37 + 9) % 100}%`,
                "--star-y": `${(index * 53 + 5) % 78}%`,
                "--star-angle": `${20 + (index * 17) % 29}deg`,
                "--star-length": `${72 + (index * 31) % 90}px`,
                "--star-end-x": `${34 + (index * 13) % 31}vw`,
                "--star-delay": `${index * 0.15 + ((index * 11) % 5) * 0.08}s`,
                "--star-duration": `${1.45 + (index % 6) * 0.21}s`,
                "--star-tint": index % 7 === 0 ? "198, 166, 107" : index % 5 === 0 ? "180, 211, 226" : "243, 238, 229",
              } as CSSProperties}
            />
          ))}
        </div>
      )}
    </>
  );
}
