"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { gridLayout, itemsRegistry } from "../data";
import { resolveGridPlacements } from "../grid-layout";
import type { GridPlacement } from "../types";

const initialPlacements = resolveGridPlacements(
  gridLayout.placements,
  gridLayout.autoFlow,
  gridLayout.columns,
  gridLayout.minRows,
);
const CELL_HEIGHT = 146;
type EditableTab = "all" | "blender" | "photography" | "scratch" | "links" | "profile";
type SavedTabLayouts = Partial<Record<Exclude<EditableTab, "all">, { columns: number; minRows: number; placements: GridPlacement[] }>>;
const SAVED_TAB_LAYOUTS_KEY = "portfolio-tab-layouts-v1";

function readSavedLayouts(): SavedTabLayouts {
  try {
    return JSON.parse(window.localStorage.getItem(SAVED_TAB_LAYOUTS_KEY) ?? "{}") as SavedTabLayouts;
  } catch {
    return {};
  }
}
const EDITABLE_TABS: { id: EditableTab; label: string }[] = [
  { id: "all", label: "メイン" },
  { id: "blender", label: "Blender" },
  { id: "photography", label: "写真" },
  { id: "scratch", label: "Scratch" },
  { id: "links", label: "リンク" },
  { id: "profile", label: "プロフィール" },
];

function itemIdsForTab(tab: EditableTab) {
  if (tab === "all") return Object.keys(itemsRegistry);
  if (tab === "blender") return ["brand", ...Object.values(itemsRegistry).filter((item) => item.type === "project" && item.tags.some((tag) => tag.label === "Blender")).map((item) => item.type === "project" ? item.id : "")];
  if (tab === "photography") return ["brand", ...Object.values(itemsRegistry).filter((item) => item.type === "project" && item.category === "Photography").map((item) => item.type === "project" ? item.id : "")];
  if (tab === "scratch") return ["brand", ...Object.values(itemsRegistry).filter((item) => item.type === "project" && item.category === "Scratch").map((item) => item.type === "project" ? item.id : "")];
  if (tab === "links") return ["brand", ...Object.values(itemsRegistry).filter((item) => item.type === "socialLink" || (item.type === "project" && item.category === "Web")).map((item) => item.type === "socialLink" || item.type === "project" ? item.id : "")];
  return ["brand", "about", "skills", "specs", "apps", "visualizer", "iss", "countdown", "status", "quote"].filter((id) => id in itemsRegistry);
}

function initialLayoutForTab(tab: EditableTab): GridPlacement[] {
  if (tab === "all") return initialPlacements.map((placement) => ({ ...placement }));
  const locallySaved = readSavedLayouts()[tab];
  if (locallySaved) return locallySaved.placements.map((placement) => ({ ...placement }));
  const configured = gridLayout.tabs[tab];
  if (configured) return configured.placements.map((placement) => ({ ...placement }));
  const brand = initialPlacements.find((placement) => placement.id === "brand");
  const placements: GridPlacement[] = brand ? [{ ...brand }] : [];
  for (const id of itemIdsForTab(tab).filter((itemId) => itemId !== "brand")) {
    let open: { column: number; row: number } | null = null;
    for (let row = 0; open === null; row++) {
      for (let column = 0; column < gridLayout.columns; column++) {
        const overlaps = placements.some((placement) =>
          column < placement.column + (placement.columnSpan ?? 1) && column + 1 > placement.column &&
          row < placement.row + (placement.rowSpan ?? 1) && row + 1 > placement.row,
        );
        if (!overlaps) {
          open = { column, row };
          break;
        }
      }
    }
    placements.push({ id, ...open });
  }
  return placements;
}

function initialSettingsForTab(tab: EditableTab) {
  if (tab === "all") return { columns: gridLayout.columns, minRows: gridLayout.minRows };
  const saved = readSavedLayouts()[tab] ?? gridLayout.tabs[tab];
  return { columns: saved?.columns ?? gridLayout.columns, minRows: saved?.minRows ?? gridLayout.minRows };
}

function labelFor(id: string, itemId = id) {
  if (itemId === "brand") return "ロゴ";
  if (itemId === "countdown") return `Countdown to ${new Date().getFullYear() + 1}`;
  const item = itemsRegistry[itemId];
  if (item?.type === "project") return item.title;
  if (item?.type === "socialLink") return item.name;
  return itemId.replaceAll("-", " ");
}

function imageFor(id: string, itemId = id) {
  const item = itemsRegistry[itemId];
  return item?.type === "project" ? item.image : null;
}

export default function LayoutEditorPage() {
  const [placements, setPlacements] = useState<GridPlacement[]>(initialPlacements);
  const [columns, setColumns] = useState(gridLayout.columns);
  const [minRows, setMinRows] = useState(gridLayout.minRows);
  const [activeTab, setActiveTab] = useState<EditableTab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const selected = placements.find((placement) => placement.id === selectedId) ?? null;
  const minOccupiedRows = Math.max(1, ...placements.map((placement) => placement.row + (placement.rowSpan ?? 1)));
  const rows = Math.max(minRows, minOccupiedRows);
  const minColumns = Math.max(1, ...placements.map((placement) => placement.column + (placement.columnSpan ?? 1)));
  const placedIds = new Set(placements.map((placement) => placement.itemId ?? placement.id));
  const unplaced = itemIdsForTab(activeTab).filter((id) => !placedIds.has(id));
  function canPlace(id: string, column: number, row: number, current = placements) {
    const moving = current.find((placement) => placement.id === id);
    if (!moving || column < 0 || row < 0 || column + (moving.columnSpan ?? 1) > columns) return false;
    const width = moving.columnSpan ?? 1;
    const height = moving.rowSpan ?? 1;
    return !current.some((other) => {
      if (other.id === id) return false;
      const otherWidth = other.columnSpan ?? 1;
      const otherHeight = other.rowSpan ?? 1;
      return column < other.column + otherWidth && column + width > other.column &&
        row < other.row + otherHeight && row + height > other.row;
    });
  }

  function firstOpenCell(width = 1, height = 1) {
    for (let row = 0; row < rows + 10; row++) {
      for (let column = 0; column < columns; column++) {
        if (column + width > columns) continue;
        const overlaps = placements.some((other) =>
          column < other.column + (other.columnSpan ?? 1) && column + width > other.column &&
          row < other.row + (other.rowSpan ?? 1) && row + height > other.row,
        );
        if (!overlaps) return { column, row };
      }
    }
    return null;
  }

  function moveTo(id: string, column: number, row: number) {
    if (!canPlace(id, column, row)) return;
    setPlacements((current) => current.map((placement) =>
      placement.id === id ? { ...placement, column, row } : placement,
    ));
    setSelectedId(id);
    setSaved(false);
  }

  function addItem(id: string) {
    const open = firstOpenCell();
    if (!open) return;
    setPlacements((current) => [...current, { id, ...open }]);
    setSelectedId(id);
    setSaved(false);
  }

  function duplicateSelected() {
    if (!selected) return;
    const sourceId = selected.itemId ?? selected.id;
    const open = firstOpenCell(selected.columnSpan ?? 1, selected.rowSpan ?? 1);
    if (!open) return;
    const nextId = (current: GridPlacement[]) => {
      let number = 2;
      while (current.some((placement) => placement.id === `${sourceId}__${number}`)) number++;
      return `${sourceId}__${number}`;
    };
    const id = nextId(placements);
    setPlacements((current) => [...current, { ...selected, ...open, id, itemId: sourceId }]);
    setSelectedId(id);
    setSaved(false);
  }

  function resizeSelected(key: "columnSpan" | "rowSpan", delta: number) {
    if (!selected) return;
    const nextSize = (selected[key] ?? 1) + delta;
    if (nextSize < 1 || (key === "columnSpan" && selected.column + nextSize > columns)) return;
    const candidate = placements.map((placement) =>
      placement.id === selected.id ? { ...placement, [key]: nextSize } : placement,
    );
    if (!canPlace(selected.id, selected.column, selected.row, candidate)) return;
    setPlacements(candidate);
    setSaved(false);
  }

  function changeTabColumns(nextColumns: number) {
    if (nextColumns >= columns) {
      setColumns(nextColumns);
      setSaved(false);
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
    setPlacements(arranged);
    setColumns(nextColumns);
    setSaved(false);
  }

  function changeTabRows(nextRows: number) {
    setMinRows(Math.max(minOccupiedRows, nextRows));
    setSaved(false);
  }

  function unplaceSelected() {
    if (!selected) return;
    setPlacements((current) => current.filter((placement) => placement.id !== selected.id));
    setSelectedId(null);
    setSaved(false);
  }

  function saveLayout() {
    if (activeTab === "all") return;
    try {
      const next = readSavedLayouts();
      next[activeTab] = { columns, minRows, placements };
      window.localStorage.setItem(SAVED_TAB_LAYOUTS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("portfolio-layout-saved"));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }

  function resetLayout() {
    if (activeTab !== "all") {
      const next = readSavedLayouts();
      delete next[activeTab];
      window.localStorage.setItem(SAVED_TAB_LAYOUTS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("portfolio-layout-saved"));
    }
    setPlacements(initialLayoutForTab(activeTab));
    const settings = initialSettingsForTab(activeTab);
    setColumns(settings.columns);
    setMinRows(settings.minRows);
    setSelectedId(null);
    setSaved(false);
  }

  function changeTab(tab: EditableTab) {
    setActiveTab(tab);
    setPlacements(initialLayoutForTab(tab));
    const settings = initialSettingsForTab(tab);
    setColumns(settings.columns);
    setMinRows(settings.minRows);
    setSelectedId(null);
    setDraggedId(null);
    setSaved(false);
  }

  const slots = Array.from({ length: columns * rows }, (_, index) => ({
    column: index % columns,
    row: Math.floor(index / columns),
  }));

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

  return (
    <main className="layout-editor">
      <header className="layout-editor__header">
        <div>
          <p className="layout-editor__eyebrow">RYUGEN / PROFILE SITE TOOLS</p>
          <h1>Grid Layout Editor</h1>
          <p className="layout-editor__description">タブを切り替えて、作品の並びとサイズを調整します。</p>
        </div>
        <div className="layout-editor__header-actions">
          <button type="button" className="layout-editor__button layout-editor__button--quiet" onClick={resetLayout}>初期配置に戻す</button>
          <Link href="/" className="layout-editor__button layout-editor__button--quiet">ポートフォリオへ戻る</Link>
        </div>
      </header>

      <section className="layout-editor__workspace">
        <div className="layout-editor__board-panel">
          <nav className="layout-editor__tab-picker" aria-label="編集するタブ">
            {EDITABLE_TABS.map((tab) => (
              <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} aria-pressed={activeTab === tab.id} onClick={() => changeTab(tab.id)}>{tab.label}</button>
            ))}
          </nav>
          <div className="layout-editor__board-toolbar">
            <div>
              <span className="layout-editor__eyebrow">EXHIBITION CANVAS</span>
              <p>{placements.length} items <span>/</span> {columns} 列 × {rows} 行</p>
            </div>
            {activeTab === "all" && <div className="layout-editor__column-control">
              <span>列数</span>
              <button type="button" aria-label="列数を減らす" onClick={() => setColumns((value) => Math.max(minColumns, value - 1))} disabled={columns <= minColumns}>−</button>
              <strong>{columns}</strong>
              <button type="button" aria-label="列数を増やす" onClick={() => setColumns((value) => value + 1)}>＋</button>
            </div>}
            {activeTab !== "all" && <div className="layout-editor__column-control">
              <span>列数</span>
              <button type="button" aria-label="列数を減らす" onClick={() => changeTabColumns(Math.max(1, columns - 1))} disabled={columns <= 1}>−</button>
              <strong>{columns}</strong>
              <button type="button" aria-label="列数を増やす" onClick={() => changeTabColumns(columns + 1)}>＋</button>
              <span>行数</span>
              <button type="button" aria-label="行数を減らす" onClick={() => changeTabRows(minRows - 1)} disabled={minRows <= minOccupiedRows}>−</button>
              <strong>{rows}</strong>
              <button type="button" aria-label="行数を増やす" onClick={() => changeTabRows(rows + 1)}>＋</button>
            </div>}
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
                return (
                  <button
                    type="button"
                    key={placement.id}
                    draggable
                    className={`layout-editor__tile${selectedId === placement.id ? " is-selected" : ""}${draggedId === placement.id ? " is-dragging" : ""}`}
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
          <p className="layout-editor__hint">画像をドラッグして移動。選択中の画像は、空きマスをクリックしても移動できます。</p>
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
                <button type="button" className="layout-editor__text-button" onClick={duplicateSelected}>カードを複製</button>
                <button type="button" className="layout-editor__text-button" onClick={unplaceSelected}>カードを削除</button>
              </>
            ) : <p className="layout-editor__empty-state">配置したい作品を選択してください。</p>}
          </section>

          <section className="layout-editor__card">
            <p className="layout-editor__eyebrow">UNPLACED WORKS</p>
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
              <div><p className="layout-editor__eyebrow">SAVE LAYOUT</p><h2>配置を保存</h2></div>
              <button type="button" className="layout-editor__copy-button" onClick={saveLayout} disabled={activeTab === "all"}>{saved ? "保存しました" : "このタブに保存"}</button>
            </div>
            <p className="layout-editor__export-help">{activeTab === "all" ? "メイン画面の配置は下のコードを app/data.tsx の gridLayout に貼り付けて反映できます。" : "保存するとこのブラウザーのポートフォリオに反映されます。永続化する場合は下のコードを app/data.tsx の gridLayout.tabs に貼り付けてください。"}</p>
            <textarea readOnly value={exportSnippet} aria-label="data.tsx 用の配置コード" />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="layout-editor__copy-button" onClick={copyExportSnippet}>{copiedCode ? "コピーしました" : "コードをコピー"}</button>
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}
