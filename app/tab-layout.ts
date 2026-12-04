import type { GridItem, GridPlacement, ProjectItem } from "./types";

export type GridCategory = "all" | "blender" | "photography" | "scratch" | "links" | "profile";
export type SubCategory = Exclude<GridCategory, "all">;

export type TabLayoutConfig = {
  columns: number;
  minRows: number;
  placements: GridPlacement[];
  excludedIds?: string[];
};

export type UserTabLayouts = Partial<Record<SubCategory, TabLayoutConfig>>;

export type GridTile = {
  item: GridItem;
  columnSpan: number;
  rowSpan: number;
};

export function getItemKey(item: GridItem): string {
  return item.type === "project" || item.type === "socialLink" || item.type === "section" || item.type === "scratchBlock" ? item.id : item.type;
}

export function getCandidateTilesForSubCategory(
  category: SubCategory,
  mainPlacements: GridPlacement[],
  registry: Record<string, GridItem>,
  allProjects: ProjectItem[],
): GridTile[] {
  const candidates: GridTile[] = [];
  const includedIds = new Set<string>();

  for (const placement of mainPlacements) {
    const item = registry[placement.itemId ?? placement.id];
    if (!item) continue;
    const key = getItemKey(item);
    if (includedIds.has(key)) continue;

    const columnSpan = placement.columnSpan ?? 1;
    const rowSpan = placement.rowSpan ?? 1;

    if (item.type === "brand") {
      candidates.push({ item, columnSpan, rowSpan });
      includedIds.add(key);
      continue;
    }
    if (item.type === "spacer") continue;

    const matches =
      (category === "blender" && item.type === "project" && (item.tags.some((t) => t.label === "Blender") || item.category === "3D")) ||
      (category === "photography" && item.type === "project" && item.category === "Photography") ||
      (category === "scratch" && item.type === "project" && item.category === "Scratch") ||
      (category === "links" && (item.type === "socialLink" || (item.type === "project" && item.category === "Web"))) ||
      (category === "profile" && item.type !== "project" && item.type !== "socialLink");

    if (matches) {
      candidates.push({ item, columnSpan, rowSpan });
      includedIds.add(key);
    }
  }

  // Append category-specific projects not placed on the main canvas
  for (const project of allProjects) {
    if (includedIds.has(project.id)) continue;
    const matchesExtra =
      (category === "links" && project.category === "Web") ||
      (category === "blender" && (project.blenderTabOnly || project.category === "3D" || project.tags.some((t) => t.label === "Blender"))) ||
      (category === "photography" && (project.photoTabOnly || project.category === "Photography")) ||
      (category === "scratch" && (project.scratchTabOnly || project.category === "Scratch"));

    if (matchesExtra) {
      candidates.push({ item: project, columnSpan: 1, rowSpan: 1 });
      includedIds.add(project.id);
    }
  }

  return candidates;
}

/**
 * Shared sub-tab layout resolver used by both PortfolioPage and LayoutEditor.
 * Guarantees 100% identical placements, spans, and auto-placement of newly added works.
 */
export function resolveSubCategoryLayout(params: {
  category: SubCategory;
  mainColumns: number;
  mainMinRows: number;
  mainPlacements: GridPlacement[];
  registry: Record<string, GridItem>;
  allProjects: ProjectItem[];
  savedLayout?: TabLayoutConfig;
}): { columns: number; minRows: number; rows: number; placements: GridPlacement[]; items: Array<GridTile | null> } {
  const { category, mainColumns, mainMinRows, mainPlacements, registry, allProjects, savedLayout } = params;
  const candidates = getCandidateTilesForSubCategory(category, mainPlacements, registry, allProjects);

  if (savedLayout) {
    const layoutColumns = Math.max(1, savedLayout.columns);
    const byId = new Map<string, GridTile>(candidates.map((tile) => [getItemKey(tile.item), tile]));

    for (const placement of savedLayout.placements) {
      const itemId = placement.itemId ?? placement.id;
      if (!byId.has(itemId) && registry[itemId]) {
        byId.set(itemId, { item: registry[itemId], columnSpan: 1, rowSpan: 1 });
      }
    }

    const resolved: GridPlacement[] = [];
    const occupied = new Set<number>();
    const placedItemIds = new Set<string>();

    for (const placement of savedLayout.placements) {
      const itemId = placement.itemId ?? placement.id;
      const tile = byId.get(itemId);
      if (!tile) continue;
      const columnSpan = Math.min(layoutColumns, Math.max(1, placement.columnSpan ?? 1));
      const rowSpan = Math.max(1, placement.rowSpan ?? 1);
      const column = Math.max(0, Math.min(layoutColumns - columnSpan, placement.column));
      const row = Math.max(0, placement.row);

      resolved.push({
        ...(placement.itemId ? { itemId: placement.itemId } : {}),
        id: placement.id,
        column,
        row,
        ...(columnSpan > 1 ? { columnSpan } : {}),
        ...(rowSpan > 1 ? { rowSpan } : {}),
      });
      placedItemIds.add(itemId);

      for (let r = row; r < row + rowSpan; r++) {
        for (let c = column; c < column + columnSpan; c++) {
          occupied.add(r * layoutColumns + c);
        }
      }
    }

    // Auto-place newly added projects in this category into the first open slots
    // unless the user explicitly removed them from this tab.
    const excludedSet = new Set(savedLayout.excludedIds ?? []);
    if (category === "links" || category === "scratch" || category === "blender" || category === "photography") {
      for (const tile of candidates) {
        if (tile.item.type !== "project") continue;
        const pid = tile.item.id;
        if (placedItemIds.has(pid) || excludedSet.has(pid)) continue;
        let row = 0;
        let column = 0;
        while (occupied.has(row * layoutColumns + column)) {
          column++;
          if (column >= layoutColumns) {
            column = 0;
            row++;
          }
        }
        resolved.push({ id: pid, column, row });
        occupied.add(row * layoutColumns + column);
        placedItemIds.add(pid);
      }
    }

    const rows = Math.max(
      savedLayout.minRows,
      1,
      ...resolved.map((p) => p.row + (p.rowSpan ?? 1)),
    );
    const items: Array<GridTile | null> = Array(layoutColumns * rows).fill(null);
    for (const p of resolved) {
      const tile = byId.get(p.itemId ?? p.id);
      if (!tile) continue;
      if (p.column < layoutColumns && p.row >= 0) {
        items[p.row * layoutColumns + p.column] = {
          item: tile.item,
          columnSpan: p.columnSpan ?? 1,
          rowSpan: p.rowSpan ?? 1,
        };
      }
    }

    return { columns: layoutColumns, minRows: savedLayout.minRows, rows, placements: resolved, items };
  }

  // Default radial layout around the brand tile
  const occupied = new Set<number>();
  const resolved: GridPlacement[] = [];
  const brandPlacement = mainPlacements.find(({ id }) => id === "brand");
  const brandTile = candidates.find(({ item }) => item.type === "brand");
  let contentRows = 1;

  if (brandPlacement && brandTile) {
    const columnSpan = brandTile.columnSpan;
    const rowSpan = brandTile.rowSpan;
    resolved.push({
      id: "brand",
      column: brandPlacement.column,
      row: brandPlacement.row,
      ...(columnSpan > 1 ? { columnSpan } : {}),
      ...(rowSpan > 1 ? { rowSpan } : {}),
    });
    for (let r = brandPlacement.row; r < brandPlacement.row + rowSpan; r++) {
      for (let c = brandPlacement.column; c < brandPlacement.column + columnSpan; c++) {
        occupied.add(r * mainColumns + c);
      }
    }
    contentRows = brandPlacement.row + rowSpan;
  }

  const brandColumn = brandPlacement?.column ?? Math.floor(mainColumns / 2);
  const brandRow = brandPlacement?.row ?? 0;
  const brandColumnSpan = brandTile?.columnSpan ?? 1;
  const brandRowSpan = brandTile?.rowSpan ?? 1;
  const brandCenterColumn = brandColumn + brandColumnSpan / 2;
  const brandCenterRow = brandRow + brandRowSpan / 2;
  const searchRows = Math.max(mainMinRows, brandRow + candidates.length * 2 + 1);

  for (const tile of candidates) {
    if (tile.item.type === "brand") continue;
    let bestPosition: { column: number; row: number; score: number } | null = null;

    for (let row = 0; row < searchRows; row++) {
      for (let column = 0; column <= mainColumns - tile.columnSpan; column++) {
        let fits = true;
        for (let y = row; y < row + tile.rowSpan && fits; y++) {
          for (let x = column; x < column + tile.columnSpan; x++) {
            if (occupied.has(y * mainColumns + x)) {
              fits = false;
              break;
            }
          }
        }
        if (!fits) continue;

        const gapColumn = Math.max(0, brandColumn - (column + tile.columnSpan), column - (brandColumn + brandColumnSpan));
        const gapRow = Math.max(0, brandRow - (row + tile.rowSpan), row - (brandRow + brandRowSpan));
        const centerColumn = column + tile.columnSpan / 2;
        const centerRow = row + tile.rowSpan / 2;
        const centerDistance = Math.hypot(centerColumn - brandCenterColumn, centerRow - brandCenterRow);
        const score = (gapColumn + gapRow) * 100 + centerDistance;
        if (!bestPosition || score < bestPosition.score) bestPosition = { column, row, score };
      }
    }

    if (!bestPosition) continue;
    const key = getItemKey(tile.item);
    resolved.push({
      id: key,
      column: bestPosition.column,
      row: bestPosition.row,
      ...(tile.columnSpan > 1 ? { columnSpan: tile.columnSpan } : {}),
      ...(tile.rowSpan > 1 ? { rowSpan: tile.rowSpan } : {}),
    });
    for (let y = bestPosition.row; y < bestPosition.row + tile.rowSpan; y++) {
      for (let x = bestPosition.column; x < bestPosition.column + tile.columnSpan; x++) {
        occupied.add(y * mainColumns + x);
      }
    }
    contentRows = Math.max(contentRows, bestPosition.row + tile.rowSpan);
  }

  const rows = Math.max(mainMinRows, contentRows);
  const byId = new Map<string, GridTile>(candidates.map((tile) => [getItemKey(tile.item), tile]));
  const items: Array<GridTile | null> = Array(mainColumns * rows).fill(null);
  for (const p of resolved) {
    const tile = byId.get(p.itemId ?? p.id);
    if (!tile) continue;
    items[p.row * mainColumns + p.column] = {
      item: tile.item,
      columnSpan: p.columnSpan ?? 1,
      rowSpan: p.rowSpan ?? 1,
    };
  }

  return { columns: mainColumns, minRows: mainMinRows, rows, placements: resolved, items };
}
