"use client";

import Image from "next/image";
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { GridItem, ProjectItem, ScratchBlockItem, SectionCardItem, SocialLinkItem } from "../types";
import { favoriteApps, pcSpecs, projects, skills } from "../data";
import { imageBlurPlaceholders, imageDimensions } from "../image-placeholders";
import type { AmbientPresetId } from "../ambient-audio";

type LightboxLayoutMode = "image-only" | "side" | "below" | "overlay";

/* ════════════════════════════════════════════
   Cell Content Router
   ════════════════════════════════════════════ */
export const CellContent = memo(function CellContent({
  item,
  imageSizes,
  onProjectSelect,
  audioAnalyser,
  soundEnabled,
  audioLabel,
  onAudioToggle,
  brandVariant,
  onBrandLogoClick,
  auroraEnabled,
  onAuroraToggle,
  presentation = "canvas",
}: {
  item: GridItem;
  imageSizes: string;
  onProjectSelect: (project: ProjectItem, trigger: HTMLButtonElement) => void;
  audioAnalyser: AnalyserNode | null;
  soundEnabled: boolean;
  audioLabel?: string;
  onAudioToggle?: () => void;
  ambientPreset?: AmbientPresetId;
  onAmbientPresetSelect?: (presetId: AmbientPresetId) => void;
  brandVariant?: string;
  onBrandLogoClick?: () => void;
  auroraEnabled?: boolean;
  onAuroraToggle?: () => void;
  presentation?: "canvas" | "list";
}) {
  switch (item.type) {
    case "project":
      return <ProjectCell item={item} imageSizes={imageSizes} onSelect={onProjectSelect} presentation={presentation} />;
    case "about":
      return <AboutCell />;
    case "socialLink":
      return <SocialLinkCell item={item} />;
    case "specs":
      return <SpecsCell />;
    case "skills":
      return <SkillsCell />;
    case "apps":
      return <FavoriteAppsCell />;
    case "visualizer":
      return <AudioVisualizerCell analyser={audioAnalyser} isPlaying={soundEnabled} label={audioLabel} animate={presentation !== "list" || soundEnabled} onToggle={onAudioToggle} />;
    case "spacer":
      return <SpacerCell />;
    case "countdown":
      return <CountdownCell />;
    case "iss":
      return <ISSPositionCell />;
    case "quote":
      return <QuoteCell />;
    case "section":
      return <SectionCardCell item={item} />;
    case "scratchBlock":
      return <ScratchBlockCell item={item} />;
    case "creativeFocus":
      return <CreativeFocusCell />;
    case "journey":
      return <JourneyCell />;
    case "archiveStats":
      return <ArchiveStatsCell />;
    case "deepSpace":
      return <DeepSpaceCell />;
    case "solarWeather":
      return <SolarWeatherCell auroraEnabled={Boolean(auroraEnabled)} onAuroraToggle={onAuroraToggle} />;
    case "skyLight":
      return <SkyLightCell />;
    case "lifeMatrix":
      return <LifeMatrixCell />;
    case "synthSeq":
      return <SynthSeqCell />;
    case "brand":
      return <BrandCell variant={brandVariant ?? "all"} onLogoClick={onBrandLogoClick} />;
    case "stat":
      return <StatCell number={item.number} label={item.label} />;
    default:
      return null;
  }
});

/* ════════════════════════════════════════════
   Cell Components
   ════════════════════════════════════════════ */

/* ── Project ── */
function ProjectCell({
  item,
  imageSizes,
  onSelect,
  presentation,
}: {
  item: ProjectItem;
  imageSizes: string;
  onSelect: (project: ProjectItem, trigger: HTMLButtonElement) => void;
  presentation: "canvas" | "list";
}) {
  const blurDataURL = imageBlurPlaceholders[item.image];
  const overlay = (
    <div className="cell-project__overlay">
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      {item.photoSettings && <p className="cell-project__photo-settings">{item.photoSettings}</p>}
      {item.scratchStats && (
        <p className="cell-project__scratch-stats" aria-label={`参照数 ${item.scratchStats.views.toLocaleString("ja-JP")}、好き ${item.scratchStats.loves.toLocaleString("ja-JP")}、お気に入り ${item.scratchStats.favorites.toLocaleString("ja-JP")}`}>
          <span>{item.scratchStats.views.toLocaleString("en-US")} VIEWS</span>
          <span aria-hidden="true">·</span>
          <span>♥ {item.scratchStats.loves.toLocaleString("en-US")}</span>
          <span aria-hidden="true">·</span>
          <span>★ {item.scratchStats.favorites.toLocaleString("en-US")}</span>
        </p>
      )}
      <div className="cell-project__tags">
        {item.tags.map((tag) => (
          <span
            key={tag.label}
            className={`cell-tag${tag.color ? ` cell-tag--${tag.color}` : ""}`}
          >
            {tag.label}
          </span>
        ))}
      </div>
    </div>
  );

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (presentation !== "canvas" || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / Math.max(1, rect.width);
    const py = (event.clientY - rect.top) / Math.max(1, rect.height);
    const rx = (0.5 - py) * 5.2;
    const ry = (px - 0.5) * 5.2;
    event.currentTarget.style.setProperty("--card-rx", `${rx.toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--card-ry", `${ry.toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--card-gx", `${(px * 100).toFixed(1)}%`);
    event.currentTarget.style.setProperty("--card-gy", `${(py * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.style.removeProperty("--card-rx");
    event.currentTarget.style.removeProperty("--card-ry");
    event.currentTarget.style.removeProperty("--card-gx");
    event.currentTarget.style.removeProperty("--card-gy");
  };

  return (
    <button
      type="button"
      className={`cell-project${presentation === "list" ? " cell-project--list" : ""}`}
      aria-label={presentation === "list"
        ? `${item.title}: ${item.description}${item.photoSettings ? ` ${item.photoSettings}` : ""}`
        : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={(event) => onSelect(item, event.currentTarget)}
    >
      <div className="cell-project__img">
        <Image
          src={item.image}
          alt={item.title}
          fill
          quality={75}
          sizes={imageSizes}
          placeholder={blurDataURL ? "blur" : "empty"}
          blurDataURL={blurDataURL}
          style={{ objectFit: "cover" }}
          draggable={false}
        />
        {item.video && <span className="cell-project__video-badge" aria-label="ループ動画作品">▶ LOOP</span>}
        {presentation === "canvas" && <span className="cell-project__glare" aria-hidden="true" />}
        {presentation === "canvas" && overlay}
      </div>
      {presentation === "list" && overlay}
    </button>
  );
}

export function ProjectLightbox({
  item,
  originRect,
  isClosing = false,
  onClose,
  onPrev,
  onNext,
  positionLabel,
}: {
  item: ProjectItem;
  originRect?: { left: number; top: number; width: number; height: number } | null;
  isClosing?: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  positionLabel?: string;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const galleryImages = (() => {
    const list = [item.image, ...(item.images ?? [])].filter(Boolean);
    return Array.from(new Set(list));
  })();
  const [activeSlide, setActiveSlide] = useState<{ itemId: string; index: number }>({ itemId: item.id, index: 0 });
  const currentSlideIndex = activeSlide.itemId === item.id ? Math.min(activeSlide.index, galleryImages.length - 1) : 0;
  const currentImage = galleryImages[currentSlideIndex] ?? item.image;
  const [imageOnly, setImageOnly] = useState(false);
  const [navDirection, setNavDirection] = useState<"initial" | "next" | "prev">("initial");

  const handlePrev = useCallback(() => {
    if (!onPrev) return;
    setNavDirection("prev");
    onPrev();
  }, [onPrev]);

  const handleNext = useCallback(() => {
    if (!onNext) return;
    setNavDirection("next");
    onNext();
  }, [onNext]);

  const currentImageRef = useRef(currentImage);
  const [imageState, setImageState] = useState<{
    src: string;
    status: "loaded" | "error";
    naturalWidth?: number;
    naturalHeight?: number;
  } | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window === "undefined"
      ? { w: 1280, h: 800 }
      : { w: window.innerWidth, h: Math.round(window.visualViewport?.height ?? window.innerHeight) },
  );
  const imageLoaded = imageState?.src === currentImage && imageState.status === "loaded";
  const imageFailed = imageState?.src === currentImage && imageState.status === "error";
  const blurDataURL = imageBlurPlaceholders[currentImage];
  const knownDims = imageDimensions[currentImage];
  const resolvedDims = imageLoaded && imageState?.naturalWidth && imageState?.naturalHeight
    ? ([imageState.naturalWidth, imageState.naturalHeight] as const)
    : knownDims;

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        w: window.innerWidth,
        h: Math.round(window.visualViewport?.height ?? window.innerHeight),
      });
    };
    window.addEventListener("resize", handleResize, { passive: true });
    window.visualViewport?.addEventListener("resize", handleResize, { passive: true });
    return () => {
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

  const artworkLayout = (() => {
    const isMobile = viewport.w <= 767;
    const hasThumbs = !imageOnly && galleryImages.length > 1;
    const fallbackMode: LightboxLayoutMode = imageOnly ? "image-only" : isMobile ? "below" : "overlay";
    if (!resolvedDims) {
      return {
        layoutMode: fallbackMode,
        style: undefined as CSSProperties | undefined,
        sidePanelStyle: undefined as CSSProperties | undefined,
        isNarrowOverlay: false,
        isSized: false,
      };
    }

    const [nw, nh] = resolvedDims;
    const aspect = nw / nh;
    const isPortrait = aspect < 0.92;
    const fit = (maxW: number, maxH: number) => {
      const fitScale = Math.min(maxW / nw, maxH / nh);
      const scale = fitScale > 1 ? Math.min(fitScale, 2.4) : fitScale;
      return {
        renderW: Math.max(1, Math.round(nw * scale)),
        renderH: Math.max(1, Math.round(nh * scale)),
      };
    };

    let layoutMode: LightboxLayoutMode;
    let renderW: number;
    let renderH: number;
    let sidePanelStyle: CSSProperties | undefined;

    if (imageOnly) {
      layoutMode = "image-only";
      const maxW = isMobile ? Math.max(200, viewport.w - 24) : viewport.w * 0.94;
      const maxH = isMobile ? Math.max(200, viewport.h - 40) : viewport.h * 0.92;
      ({ renderW, renderH } = fit(maxW, maxH));
    } else if (!isMobile && isPortrait && viewport.w >= 860) {
      layoutMode = "side";
      const panelW = viewport.w >= 1100 ? 328 : 288;
      const horizReserve = viewport.w >= 1100 ? 188 : 164;
      const vertReserve = hasThumbs ? 204 : 144;
      const maxW = Math.max(240, Math.min(viewport.w - horizReserve, 1280) - panelW);
      const maxH = Math.max(280, Math.min(viewport.h - vertReserve, 840));
      ({ renderW, renderH } = fit(maxW, maxH));
      sidePanelStyle = {
        width: `${renderW > 0 ? panelW : 320}px`,
        height: `${renderH}px`,
        maxHeight: `${renderH}px`,
      };
    } else if (isMobile) {
      layoutMode = "below";
      const maxW = Math.max(200, viewport.w - 24);
      const maxH = isPortrait
        ? Math.max(260, Math.min(viewport.h * 0.66, 600))
        : Math.max(200, Math.min(viewport.h * 0.56, 500));
      ({ renderW, renderH } = fit(maxW, maxH));
    } else {
      const horizReserve = 164;
      const vertReserve = hasThumbs ? 204 : 144;
      if (isPortrait) {
        layoutMode = "below";
        const maxW = Math.max(260, viewport.w - horizReserve);
        const maxH = Math.max(260, Math.min(viewport.h * 0.62, 600));
        ({ renderW, renderH } = fit(maxW, maxH));
      } else {
        const maxW = Math.max(280, Math.min(viewport.w - horizReserve, 1440));
        const maxH = Math.max(260, Math.min(viewport.h - vertReserve, 920));
        ({ renderW, renderH } = fit(maxW, maxH));
        if (renderW < 460 || renderH < 340) {
          layoutMode = "below";
          ({ renderW, renderH } = fit(maxW, Math.max(200, Math.min(viewport.h - 260, 620))));
        } else {
          layoutMode = "overlay";
        }
      }
    }

    return {
      layoutMode,
      style: { width: `${renderW}px`, aspectRatio: `${nw} / ${nh}` } as CSSProperties,
      sidePanelStyle,
      isNarrowOverlay: layoutMode === "overlay" && renderW < 640,
      isSized: true,
    };
  })();

  const originStyle = (() => {
    if (!originRect || typeof window === "undefined") return undefined;
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const dx = originRect.left + originRect.width / 2 - vw / 2;
    const dy = originRect.top + originRect.height / 2 - vh / 2;
    const targetWidth = Math.min(1120, vw * 0.9);
    const scale = Math.max(0.32, Math.min(0.72, originRect.width / Math.max(1, targetWidth)));
    return {
      "--lb-dx": `${dx.toFixed(1)}px`,
      "--lb-dy": `${dy.toFixed(1)}px`,
      "--lb-scale": `${scale.toFixed(3)}`,
    } as CSSProperties;
  })();

  useEffect(() => {
    currentImageRef.current = currentImage;
  }, [currentImage]);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && onPrev) {
        event.preventDefault();
        handlePrev();
        return;
      }
      if (event.key === "ArrowRight" && onNext) {
        event.preventDefault();
        handleNext();
        return;
      }
      if (galleryImages.length > 1 && event.key === "ArrowUp") {
        event.preventDefault();
        setActiveSlide({
          itemId: item.id,
          index: (currentSlideIndex - 1 + galleryImages.length) % galleryImages.length,
        });
        return;
      }
      if (galleryImages.length > 1 && event.key === "ArrowDown") {
        event.preventDefault();
        setActiveSlide({
          itemId: item.id,
          index: (currentSlideIndex + 1) % galleryImages.length,
        });
        return;
      }
      if (event.key.toLowerCase() === "h" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setImageOnly((prev) => !prev);
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentSlideIndex, galleryImages.length, handleNext, handlePrev, item.id, onPrev, onNext]);

  const externalLabel = item.category === "Scratch"
    ? "Scratchで開く"
    : item.category === "Web"
      ? "Webサイトを開く"
      : "外部リンクを開く";

  const frameDirectionClass = isClosing
    ? " is-closing"
    : navDirection === "next"
      ? " is-slide-next"
      : navDirection === "prev"
        ? " is-slide-prev"
        : "";

  return (
    <div
      ref={panelRef as React.RefObject<HTMLDivElement | null>}
      className={`project-lightbox${isClosing ? " is-closing" : ""}${imageOnly ? " is-image-only" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-lightbox-title"
      onClick={onClose}
    >
      {/* Floating top bar */}
      {!imageOnly && (
        <header className="project-lightbox__topbar" onClick={(event) => event.stopPropagation()}>
          <div className="project-lightbox__meta">
            <span className="project-lightbox__category">{item.category}</span>
            {positionLabel && <span className="project-lightbox__counter">{positionLabel}</span>}
            {galleryImages.length > 1 && (
              <span className="project-lightbox__counter">
                IMAGE {currentSlideIndex + 1} / {galleryImages.length}
              </span>
            )}
          </div>
          <div className="project-lightbox__top-actions">
            <button
              ref={closeButtonRef}
              type="button"
              className="project-lightbox__close"
              aria-label="作品の詳細を閉じる"
              onClick={onClose}
            >
              <span className="project-lightbox__close-text">閉じる</span>
              <kbd className="project-lightbox__kbd">ESC</kbd>
              <span className="project-lightbox__close-icon" aria-hidden="true">×</span>
            </button>
          </div>
        </header>
      )}

      {/* Side navigation arrows floating outside the artwork */}
      {!imageOnly && onPrev && (
        <button
          type="button"
          className="project-lightbox__nav project-lightbox__nav--prev"
          aria-label="前の作品へ"
          title="前の作品 (←)"
          onClick={(event) => {
            event.stopPropagation();
            handlePrev();
          }}
        >
          <span aria-hidden="true">‹</span>
        </button>
      )}
      {!imageOnly && onNext && (
        <button
          type="button"
          className="project-lightbox__nav project-lightbox__nav--next"
          aria-label="次の作品へ"
          title="次の作品 (→)"
          onClick={(event) => {
            event.stopPropagation();
            handleNext();
          }}
        >
          <span aria-hidden="true">›</span>
        </button>
      )}

      {/* Center showcase: large true-aspect artwork with title & description overlaid inside the bottom of the image */}
      <div className="project-lightbox__scroller">
        <div className="project-lightbox__stage">
          <figure
            key={item.id}
            className={`project-lightbox__frame${frameDirectionClass}${artworkLayout.layoutMode === "side" ? " is-side-panel" : ""}${artworkLayout.layoutMode === "below" ? " is-caption-below" : ""}`}
            style={navDirection === "initial" || isClosing ? originStyle : undefined}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={`project-lightbox__media${currentImage.endsWith(".svg") ? " is-svg" : ""}`}>
              {/* Prominent expand / restore icon button anchored to the artwork top-right */}
              <button
                type="button"
                className={`project-lightbox__expand-btn${imageOnly ? " is-active" : ""}`}
                aria-label={imageOnly ? "詳細表示に戻す" : "画像のみを拡大表示"}
                aria-pressed={imageOnly}
                title={imageOnly ? "詳細表示に戻す (H)" : "画像のみ拡大 (H)"}
                onClick={(event) => {
                  event.stopPropagation();
                  setImageOnly((prev) => !prev);
                }}
              >
                {imageOnly ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="4 14 10 14 10 20" />
                    <polyline points="20 10 14 10 14 4" />
                    <line x1="14" y1="10" x2="21" y2="3" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                )}
              </button>
              {imageFailed ? (
                <div className="project-lightbox__error" role="status" aria-live="polite">
                  画像を読み込めませんでした
                </div>
              ) : item.video && currentSlideIndex === 0 ? (
                <video
                  key={item.video}
                  src={item.video}
                  poster={currentImage}
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={artworkLayout.style}
                  className={`project-lightbox__artwork is-loaded${artworkLayout.isSized ? " is-sized" : ""}`}
                  onClick={onClose}
                  onLoadedMetadata={(event) => {
                    const v = event.currentTarget;
                    if (currentImageRef.current === currentImage) {
                      setImageState({
                        src: currentImage,
                        status: "loaded",
                        naturalWidth: v.videoWidth || undefined,
                        naturalHeight: v.videoHeight || undefined,
                      });
                    }
                  }}
                  onError={() => {
                    if (currentImageRef.current === currentImage) setImageState({ src: currentImage, status: "error" });
                  }}
                />
              ) : (
                <Image
                  key={currentImage}
                  src={currentImage}
                  alt={item.title}
                  width={knownDims?.[0] ?? 1920}
                  height={knownDims?.[1] ?? 1440}
                  unoptimized
                  placeholder={blurDataURL ? "blur" : "empty"}
                  blurDataURL={blurDataURL}
                  style={artworkLayout.style}
                  className={`project-lightbox__artwork${artworkLayout.isSized ? " is-sized" : ""}${imageLoaded || blurDataURL ? " is-loaded" : ""}`}
                  onClick={onClose}
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    if (currentImageRef.current === currentImage) {
                      setImageState({
                        src: currentImage,
                        status: "loaded",
                        naturalWidth: img.naturalWidth || undefined,
                        naturalHeight: img.naturalHeight || undefined,
                      });
                    }
                  }}
                  onError={() => {
                    if (currentImageRef.current === currentImage) setImageState({ src: currentImage, status: "error" });
                  }}
                />
              )}
            </div>

            {/* Title & description overlaid inside the bottom of the artwork (or side-by-side / stacked below) */}
            {!imageOnly && (
              <figcaption
                className={`project-lightbox__overlay${isClosing ? " is-closing" : ""}${artworkLayout.layoutMode === "side" ? " is-side" : ""}${artworkLayout.layoutMode === "below" ? " is-below" : ""}${artworkLayout.isNarrowOverlay ? " is-narrow" : ""}`}
                style={artworkLayout.layoutMode === "side" ? artworkLayout.sidePanelStyle : undefined}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="project-lightbox__overlay-main">
                  <div className="project-lightbox__heading">
                    <h2 id="project-lightbox-title">{item.title}</h2>
                    <p>{item.description}</p>
                    {item.photoSettings && <p className="cell-project__photo-settings">{item.photoSettings}</p>}
                    {item.scratchStats && (
                      <p className="cell-project__scratch-stats cell-project__scratch-stats--detail">
                        <span>{item.scratchStats.views.toLocaleString("en-US")} VIEWS</span>
                        <span aria-hidden="true">·</span>
                        <span>♥ {item.scratchStats.loves.toLocaleString("en-US")} LOVES</span>
                        <span aria-hidden="true">·</span>
                        <span>★ {item.scratchStats.favorites.toLocaleString("en-US")} FAVS</span>
                        {item.scratchStats.remixes > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>↻ {item.scratchStats.remixes.toLocaleString("en-US")} REMIXES</span>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="project-lightbox__aside">
                    <div className="cell-project__tags">
                      {item.tags.map((tag) => (
                        <span key={tag.label} className={`cell-tag${tag.color ? ` cell-tag--${tag.color}` : ""}`}>{tag.label}</span>
                      ))}
                    </div>
                    {item.link !== "#" && (
                      <a className="project-lightbox__external" href={item.link} target="_blank" rel="noopener noreferrer">
                        {externalLabel} <span aria-hidden="true">↗</span>
                      </a>
                    )}
                  </div>
                </div>
              </figcaption>
            )}
          </figure>

          {/* Multi-image thumbnail strip (when a work has multiple images) */}
          {!imageOnly && galleryImages.length > 1 && (
            <div className="project-lightbox__thumbs" onClick={(event) => event.stopPropagation()} aria-label="作品内の画像切替">
              {galleryImages.map((imgSrc, idx) => (
                <button
                  key={imgSrc}
                  type="button"
                  className={`project-lightbox__thumb${idx === currentSlideIndex ? " is-active" : ""}`}
                  aria-label={`${idx + 1}枚目の画像を表示`}
                  aria-pressed={idx === currentSlideIndex}
                  onClick={() => setActiveSlide({ itemId: item.id, index: idx })}
                >
                  <Image src={imgSrc} alt="" fill sizes="72px" style={{ objectFit: "cover" }} />
                </button>
              ))}
            </div>
          )}

          {!imageOnly && (
            <div className="project-lightbox__hint" aria-hidden="true">
              {onPrev && onNext && <span>← → 作品切替</span>}
              {galleryImages.length > 1 && <span>↑ ↓ 画像切替</span>}
              <span>H 画像のみ切替 · 画像クリック / ESC で戻る</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── About ── */
function AboutCell() {
  return (
    <div className="cell-info cell-about">
      <span className="cell-eyebrow">01 / PROFILE</span>
      <h2>About Me</h2>
      <p>
        16歳。Scratchでゲームを作り、Blenderでさまざまな作品を制作しています。
        最近はAIを活用したWebアプリ開発にも取り組んでいます。
        このサイトもChatGPTとCodexを使って作成しました。
      </p>
    </div>
  );
}

/* ── Social Link ── */
function SocialLinkCell({ item }: { item: SocialLinkItem }) {
  const [activeImage, setActiveImage] = useState(0);
  const images = item.images;

  useEffect(() => {
    if (!images || images.length < 2) return;

    const interval = window.setInterval(() => {
      setActiveImage((current) => (current + 1) % images.length);
    }, 6000);

    return () => window.clearInterval(interval);
  }, [images]);

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="cell-social-link"
      aria-label={`${item.name} ${item.handle} を開く`}
      onClick={(event) => event.stopPropagation()}
    >
      {images?.map((image, index) => (
        <Image
          key={image}
          className={`cell-social-link__backdrop${index === activeImage ? " is-active" : ""}`}
          src={image}
          alt=""
          fill
          quality={60}
          sizes="280px"
          aria-hidden="true"
          draggable={false}
        />
      ))}
      <span className="cell-social-link__eyebrow">SOCIAL / NETWORK</span>
      <span className="cell-social-link__icon" aria-hidden="true">{item.icon}</span>
      <span className="cell-social-link__name">{item.name}</span>
      <span className="cell-social-link__handle">{item.handle}</span>
      <span className="cell-social-link__arrow" aria-hidden="true">↗</span>
    </a>
  );
}

/* ── Specs ── */
function SpecsCell() {
  return (
    <div className="cell-info cell-specs">
      <span className="cell-eyebrow">02 / WORKSTATION</span>
      <h2>PC Specs</h2>
      <ul className="spec-list">
        {pcSpecs.map((s) => (
          <li key={s.label} className="spec-row">
            <span className="spec-row__label">{s.label}</span>
            <span className="spec-row__value">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Skills ── */
function SkillsCell() {
  const groups = [
    { label: "PROGRAMMING", items: skills.filter((skill) => ["Python", "Scratch"].includes(skill)) },
    { label: "3D", items: skills.filter((skill) => skill === "Blender") },
    { label: "WEB", items: skills.filter((skill) => skill === "HTML/CSS") },
  ];

  return (
    <div className="cell-info cell-skills">
      <span className="cell-eyebrow">03 / TOOLKIT</span>
      <h2>Skills</h2>
      <div className="skills-groups">
        {groups.map((group) => (
          <div key={group.label} className="skills-group">
            <span className="skills-group__label">{group.label}</span>
            <div className="skills-group__items">
              {group.items.map((skill) => (
                <span key={skill} className="skill-chip">{skill === "Python" ? "Python · AtCoder" : skill}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Favorite Apps ── */
function FavoriteAppsCell() {
  return (
    <div className="cell-info cell-apps">
      <span className="cell-eyebrow">04 / FAVORITES</span>
      <h2>Favorite Apps</h2>
      <div className="favorite-apps-wrap">
        {favoriteApps.map((app, index) => (
          <span key={app} className="favorite-app-chip">
            <span className="favorite-app-chip__index">{String(index + 1).padStart(2, "0")}</span>
            <span className="favorite-app-chip__name">{app}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── Audio Visualizer ── */
function AudioVisualizerCell({
  analyser,
  isPlaying,
  label,
  animate,
  onToggle,
}: {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  label?: string;
  animate: boolean;
  onToggle?: () => void;
}) {
  const barsRef = useRef<SVGGElement>(null);
  const barCount = 48;
  const innerRadius = 44;

  useEffect(() => {
    const frequencyData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let frame = 0;
    const draw = (time: number, shouldAnimate: boolean) => {
      if (analyser && frequencyData) analyser.getByteFrequencyData(frequencyData);
      const bars = barsRef.current?.children;
      if (bars) {
        for (let index = 0; index < bars.length; index++) {
          const bin = frequencyData
            ? Math.min(frequencyData.length - 1, Math.floor((index / bars.length) * frequencyData.length * 0.85))
            : 0;
          const fallback = shouldAnimate && isPlaying ? 0.12 + (Math.sin(time / 310 + index * 1.35) + 1) * 0.12 : 0.04;
          const level = shouldAnimate && frequencyData ? frequencyData[bin] / 255 : fallback;
          const angle = (index / bars.length) * Math.PI * 2;
          const endRadius = innerRadius + 5 + level * 27;
          const line = bars[index] as SVGLineElement;
          line.setAttribute("x1", `${Math.cos(angle) * innerRadius}`);
          line.setAttribute("y1", `${Math.sin(angle) * innerRadius}`);
          line.setAttribute("x2", `${Math.cos(angle) * endRadius}`);
          line.setAttribute("y2", `${Math.sin(angle) * endRadius}`);
          line.style.opacity = `${0.34 + level * 0.56}`;
        }
      }
      if (shouldAnimate) frame = requestAnimationFrame((nextTime) => draw(nextTime, true));
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animate && isPlaying && !reducedMotion) frame = requestAnimationFrame((time) => draw(time, true));
    else draw(0, false);
    return () => cancelAnimationFrame(frame);
  }, [analyser, animate, isPlaying]);

  return (
    <button
      type="button"
      className={`audio-visualizer${isPlaying ? " is-playing" : ""}`}
      aria-label={isPlaying ? "BGMを停止" : "BGMを再生"}
      aria-pressed={isPlaying}
      onClick={onToggle}
    >
      <svg className="audio-visualizer__shape" viewBox="-90 -90 180 180" focusable="false" aria-hidden="true">
        <circle className="audio-visualizer__guide" r={innerRadius - 2} />
        <circle className="audio-visualizer__guide audio-visualizer__guide--outer" r={innerRadius + 32} />
        <g ref={barsRef} className="audio-visualizer__spectrum">
          {Array.from({ length: barCount }, (_, index) => <line key={index} className="audio-visualizer__line" />)}
        </g>
        <circle className="audio-visualizer__core" r="2" />
      </svg>
      <span className="audio-visualizer__caption" aria-hidden="true">{isPlaying ? (label ?? "GALLERY MIST") : "CLICK TO PLAY"}</span>
    </button>
  );
}

/* ── Negative space ── */
function SpacerCell() {
  return <div className="spacer-card" aria-hidden="true" />;
}

interface IssPosition {
  latitude: number;
  longitude: number;
  altitude?: number;
  velocity?: number;
  timestamp: number;
  stale?: boolean;
}

interface IssStoreState {
  position: IssPosition | null;
  status: "loading" | "live" | "stale" | "offline";
}

const ISS_STORAGE_KEY = "portfolio-iss-pos-v1";
const ISS_STORAGE_MAX_AGE_MS = 15 * 60_000;
const ISS_POLL_INTERVAL_MS = 15_000;
const ISS_ERROR_BACKOFF_MS = 25_000;
const ISS_SERVER_SNAPSHOT: IssStoreState = { position: null, status: "loading" };

let issState: IssStoreState = ISS_SERVER_SNAPSHOT;
let issHydrated = false;
let issTimer = 0;
let issInflight = false;
let issVisibilityBound = false;
const issListeners = new Set<() => void>();

function isValidIssPosition(data: unknown): data is IssPosition {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Record<string, unknown>;
  const { latitude, longitude, altitude, velocity, timestamp } = candidate;
  if (
    typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0
  ) {
    return false;
  }
  if (altitude !== undefined && (typeof altitude !== "number" || !Number.isFinite(altitude) || altitude <= 0)) {
    return false;
  }
  if (velocity !== undefined && (typeof velocity !== "number" || !Number.isFinite(velocity) || velocity <= 0)) {
    return false;
  }
  return true;
}

function emitIssChange() {
  for (const listener of issListeners) {
    listener();
  }
}

function hydrateIssFromStorage() {
  if (issHydrated || typeof window === "undefined") return;
  issHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(ISS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; position?: unknown };
    if (
      typeof parsed.savedAt === "number" &&
      Date.now() - parsed.savedAt <= ISS_STORAGE_MAX_AGE_MS &&
      isValidIssPosition(parsed.position)
    ) {
      issState = { position: parsed.position, status: "stale" };
    }
  } catch {
    // Ignore unavailable or malformed sessionStorage.
  }
}

function scheduleIssPoll(delayMs: number) {
  if (typeof window === "undefined" || issListeners.size === 0 || document.hidden) return;
  window.clearTimeout(issTimer);
  issTimer = window.setTimeout(() => {
    void refreshIssPosition();
  }, delayMs);
}

async function refreshIssPosition() {
  if (typeof window === "undefined" || issListeners.size === 0) return;
  if (document.hidden || issInflight) return;

  issInflight = true;
  window.clearTimeout(issTimer);

  try {
    const response = await fetch("/api/iss", { cache: "no-store" });
    if (!response.ok) throw new Error("ISS position unavailable");
    const data: unknown = await response.json();
    if (!isValidIssPosition(data)) {
      throw new Error("Invalid ISS position");
    }

    issState = {
      position: data,
      status: data.stale ? "stale" : "live",
    };

    try {
      window.sessionStorage.setItem(
        ISS_STORAGE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          position: {
            latitude: data.latitude,
            longitude: data.longitude,
            ...(data.altitude !== undefined ? { altitude: data.altitude } : {}),
            ...(data.velocity !== undefined ? { velocity: data.velocity } : {}),
            timestamp: data.timestamp,
          },
        }),
      );
    } catch {
      // Ignore storage quota errors.
    }

    emitIssChange();
    scheduleIssPoll(ISS_POLL_INTERVAL_MS);
  } catch {
    const nextStatus = issState.position ? "stale" : "offline";
    if (issState.status !== nextStatus) {
      issState = { position: issState.position, status: nextStatus };
      emitIssChange();
    }
    scheduleIssPoll(ISS_ERROR_BACKOFF_MS);
  } finally {
    issInflight = false;
  }
}

function handleIssVisibilityChange() {
  if (typeof document === "undefined") return;
  if (document.hidden) {
    window.clearTimeout(issTimer);
  } else if (issListeners.size > 0) {
    void refreshIssPosition();
  }
}

function subscribeIss(listener: () => void) {
  hydrateIssFromStorage();
  const isFirst = issListeners.size === 0;
  issListeners.add(listener);

  if (typeof document !== "undefined" && !issVisibilityBound) {
    document.addEventListener("visibilitychange", handleIssVisibilityChange);
    issVisibilityBound = true;
  }

  if (isFirst) {
    void refreshIssPosition();
  }

  return () => {
    issListeners.delete(listener);
    if (issListeners.size === 0) {
      window.clearTimeout(issTimer);
      if (typeof document !== "undefined" && issVisibilityBound) {
        document.removeEventListener("visibilitychange", handleIssVisibilityChange);
        issVisibilityBound = false;
      }
    }
  };
}

function getIssSnapshot(): IssStoreState {
  return issState;
}

function getIssServerSnapshot(): IssStoreState {
  return ISS_SERVER_SNAPSHOT;
}

function ISSPositionCell() {
  const iss = useSyncExternalStore(subscribeIss, getIssSnapshot, getIssServerSnapshot);

  const latitude = iss.position?.latitude;
  const longitude = iss.position?.longitude;
  const formatCoordinate = (value: number | undefined, positive: string, negative: string) =>
    value === undefined ? "—" : `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

  const stateClassName =
    iss.status === "live"
      ? "cell-iss__state is-live"
      : iss.status === "stale"
        ? "cell-iss__state is-stale"
        : "cell-iss__state";

  const stateLabel =
    iss.status === "live"
      ? "LIVE"
      : iss.status === "stale"
        ? "CACHED"
        : iss.status === "loading"
          ? "SEARCHING"
          : "NO SIGNAL";

  return (
    <section className="cell-info cell-iss" aria-label="International Space Station position">
      <div className="cell-iss__eyebrow">
        <span>ISS / LIVE POSITION</span>
        <span className={stateClassName}>
          <i aria-hidden="true" />{stateLabel}
        </span>
      </div>
      <div className="cell-iss__map" role="img" aria-label="緯度と経度に基づくISSのおおよその位置">
        <div className="cell-iss__map-land" aria-hidden="true" />
        {latitude !== undefined && longitude !== undefined && (
          <span
            className="cell-iss__marker"
            style={{
              left: `${((longitude + 180) / 360) * 100}%`,
              top: `${((90 - latitude) / 180) * 100}%`,
            }}
          />
        )}
      </div>
      <div className="cell-iss__coordinates">
        <span><small>LAT</small>{formatCoordinate(latitude, "N", "S")}</span>
        <span><small>LON</small>{formatCoordinate(longitude, "E", "W")}</span>
      </div>
      {iss.position?.altitude !== undefined && iss.position?.velocity !== undefined && (
        <div className="cell-iss__telemetry">
          <span><small>ALTITUDE</small>{iss.position.altitude.toFixed(1)} km</span>
          <span><small>VELOCITY</small>{Math.round(iss.position.velocity).toLocaleString("en-US")} km/h</span>
        </div>
      )}
      <div className="cell-iss__footnote">
        {iss.position ? (
          <time dateTime={new Date(iss.position.timestamp * 1000).toISOString()}>
            UPDATED {new Date(iss.position.timestamp * 1000).toISOString().slice(11, 19)} UTC · 15 SEC
          </time>
        ) : (
          "EARTH ORBIT · REFRESHES EVERY 15 SEC"
        )}
      </div>
    </section>
  );
}

function CountdownCell() {
  const [remaining, setRemaining] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    progress: 0,
    yearPercent: 0,
    currentYear: 0,
    nextYear: 0,
  });

  useEffect(() => {
    const update = () => {
      const now = Date.now();
      const currentYear = new Date(now).getFullYear();
      const nextYear = currentYear + 1;
      const startOfYear = new Date(currentYear, 0, 1).getTime();
      const startOfNextYear = new Date(nextYear, 0, 1).getTime();
      const milliseconds = Math.max(0, startOfNextYear - now);
      const totalSeconds = Math.floor(milliseconds / 1000);
      const progress = Math.min(100, Math.max(0, ((now - startOfYear) / (startOfNextYear - startOfYear)) * 100));
      setRemaining({
        days: Math.floor(totalSeconds / 86400),
        hours: Math.floor((totalSeconds % 86400) / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60,
        progress,
        yearPercent: Math.round(progress),
        currentYear,
        nextYear,
      });
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="cell-info cell-countdown"
      aria-label={remaining.nextYear ? `${remaining.days} days until ${remaining.nextYear}` : "Countdown to New Year"}
    >
      <span className="cell-countdown__eyebrow">UNTIL {remaining.nextYear || "NEW YEAR"}</span>
      <strong className="cell-countdown__days"><span>{remaining.days}</span><small>DAYS</small></strong>
      <span className="cell-countdown__time">
        {String(remaining.hours).padStart(2, "0")}:{String(remaining.minutes).padStart(2, "0")}:{String(remaining.seconds).padStart(2, "0")}
      </span>
      <div className="cell-countdown__progress-label">
        <span>YEAR ELAPSED</span>
        <span>{remaining.yearPercent}%</span>
      </div>
      <div
        className="cell-countdown__progress"
        role="progressbar"
        aria-label={`${remaining.yearPercent}% of ${remaining.currentYear || "the current year"} elapsed`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={remaining.yearPercent}
      >
        <span style={{ width: `${remaining.progress}%` }} />
      </div>
      <div className="cell-countdown__years" aria-hidden="true">
        <span>{remaining.currentYear || "—"}</span>
        <span>{remaining.nextYear || "—"}</span>
      </div>
    </div>
  );
}

/* ── Quote / Now ── */
function QuoteCell() {
  return (
    <div className="cell-info cell-quote">
      <span className="cell-eyebrow">05 / NOW</span>
      <h2>Exploring</h2>
      <p>
        Blenderでの3DCG表現と、AIを取り入れた実用的なWebツール制作を並行して探求しています。
      </p>
    </div>
  );
}

/* ── Brand ── */
const BRAND_COPY: Record<string, { index: string; eyebrow: string; discipline: string }> = {
  all: { index: "00", eyebrow: "PORTFOLIO ARCHIVE", discipline: "3DCG · PHOTO · CODE" },
  blender: { index: "01", eyebrow: "3D & LIGHTING", discipline: "BLENDER · SHADERS · SCENES" },
  photography: { index: "02", eyebrow: "PHOTOGRAPHY", discipline: "LANDSCAPE · BOTANICAL · LIGHT" },
  scratch: { index: "03", eyebrow: "INTERACTIVE PLAY", discipline: "SCRATCH · LOGIC · SYSTEMS" },
  links: { index: "04", eyebrow: "WEB & CHANNELS", discipline: "TOOLS · SOCIAL · DIRECTORY" },
  profile: { index: "05", eyebrow: "ABOUT & TELEMETRY", discipline: "PROFILE · SPECS · LIVE" },
};

function BrandCell({ variant, onLogoClick }: { variant: string; onLogoClick?: () => void }) {
  const copy = BRAND_COPY[variant] ?? BRAND_COPY.all;

  return (
    <div className={`brand-cell brand-cell--${variant}`}>
      <button type="button" className="brand-cell__logo" aria-label="Ryugen Logo" onClick={onLogoClick}>
        <Image
          src="/Logo.jpg"
          alt="Ryugen Logo"
          width={160}
          height={160}
          sizes="140px"
          priority
          draggable={false}
        />
      </button>
      <span className="brand-cell__divider" aria-hidden="true" />
      <div className="brand-cell__copy">
        <div className="brand-cell__meta">
          <span className="brand-cell__dot" aria-hidden="true" />
          <span className="brand-cell__index">{copy.index}</span>
          <span className="brand-cell__sep" aria-hidden="true">/</span>
          <span className="cell-eyebrow">{copy.eyebrow}</span>
        </div>
        <h1>RYUGEN</h1>
        <span className="brand-cell__rule" aria-hidden="true" />
        <div className="brand-cell__sub">
          <span className="brand-cell__role">Creative Developer</span>
          <span className="brand-cell__discipline">{copy.discipline}</span>
        </div>
      </div>
    </div>
  );
}

/* ── Stat ── */
function StatCell({ number, label }: { number: string; label: string }) {
  return (
    <div className="cell-info cell-stat">
      <div className="stat-number">{number}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

/* ── Section Title Card ── */
function SectionCardCell({ item }: { item: SectionCardItem }) {
  return (
    <div className="cell-info cell-section">
      <span className="cell-eyebrow">{item.eyebrow}</span>
      <h2>{item.title}</h2>
      <p>{item.description}</p>
      {item.count && (
        <div className="cell-section__footer">
          <span className="cell-section__rule" aria-hidden="true" />
          <span className="cell-section__count">{item.count}</span>
        </div>
      )}
    </div>
  );
}

/* ── Creative Focus (Profile) ── */
function CreativeFocusCell() {
  const pillars = [
    { label: "3D / Blender", detail: "モデリング・質感・ループ映像" },
    { label: "Web Apps", detail: "学習ツール・シミュレータ開発" },
    { label: "Scratch", detail: "物理・アクションゲーム制作" },
    { label: "Photo", detail: "光と季節を切り取るスナップ" },
  ];

  return (
    <div className="cell-info cell-focus">
      <span className="cell-eyebrow">06 / FOCUS</span>
      <h2>What I Make</h2>
      <ul className="focus-list">
        {pillars.map((pillar) => (
          <li key={pillar.label} className="focus-row">
            <span className="focus-row__label">{pillar.label}</span>
            <span className="focus-row__detail">{pillar.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Journey (Profile) ── */
function JourneyCell() {
  const milestones = [
    { phase: "01", title: "Scratch", detail: "ゲーム制作を開始（代表作は18万再生超）" },
    { phase: "02", title: "Blender", detail: "3DCG・映像表現をYouTubeで発信" },
    { phase: "03", title: "Python", detail: "AtCoderでアルゴリズムと基礎力を習得" },
    { phase: "04", title: "AI × Web", detail: "LogiGridなど実用Webアプリを継続制作" },
  ];

  return (
    <div className="cell-info cell-journey">
      <span className="cell-eyebrow">07 / TIMELINE</span>
      <h2>Journey</h2>
      <ol className="journey-list">
        {milestones.map((step) => (
          <li key={step.phase} className="journey-row">
            <span className="journey-row__dot" aria-hidden="true" />
            <div className="journey-row__body">
              <strong>{step.title}</strong>
              <span>{step.detail}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ── Archive Stats (Profile) ── */
function ArchiveStatsCell() {
  const counts = {
    blender: projects.filter((p) => p.category === "3D" || p.tags.some((t) => t.label === "Blender")).length,
    scratch: projects.filter((p) => p.category === "Scratch").length,
    photo: projects.filter((p) => p.category === "Photography").length,
    web: projects.filter((p) => p.category === "Web").length,
  };
  const metrics = [
    { label: "3D / BLENDER", value: String(counts.blender).padStart(2, "0") },
    { label: "SCRATCH", value: String(counts.scratch).padStart(2, "0") },
    { label: "PHOTO", value: String(counts.photo).padStart(2, "0") },
    { label: "WEB APPS", value: String(counts.web).padStart(2, "0") },
  ];

  return (
    <div className="cell-info cell-archive">
      <span className="cell-eyebrow">08 / ARCHIVE</span>
      <h2>Works</h2>
      <div className="archive-grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="archive-metric">
            <strong className="archive-metric__value">{metric.value}</strong>
            <span className="archive-metric__label">{metric.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Scratch Block Background Object ── */
function ScratchBlockCell({ item }: { item: ScratchBlockItem }) {
  return (
    <div
      className={`scratch-bg-object scratch-bg-object--${item.id}${item.size === "mini" ? " scratch-bg-object--mini" : ""}`}
      aria-hidden="true"
    >
      <Image
        src={item.src}
        alt=""
        width={item.width}
        height={item.height}
        unoptimized
        loading="lazy"
        draggable={false}
      />
    </div>
  );
}

const SCRATCH_BG_BLOCKS = [
  { id: "start", src: "/works/scratch/blocks/new-game-init.svg", width: 394, height: 350 },
  { id: "longjump", src: "/works/scratch/blocks/long-jump.svg", width: 352, height: 522 },
  { id: "controls", src: "/works/scratch/blocks/arrow-controls.svg", width: 477, height: 942 },
  { id: "clone", src: "/works/scratch/blocks/random-clone.svg", width: 606, height: 958 },
  { id: "math", src: "/works/scratch/blocks/prime-check.svg", width: 684, height: 866 },
  { id: "miniMove", src: "/works/scratch/blocks/block-goto-xy.svg", width: 210, height: 68 },
  { id: "miniRandom", src: "/works/scratch/blocks/block-pick-random.svg", width: 239, height: 52 },
  { id: "miniKey", src: "/works/scratch/blocks/block-key-pressed.svg", width: 281, height: 52 },
] as const;

export function ScratchBackgroundObjects() {
  return (
    <div className="scratch-mobile-bg" aria-hidden="true">
      {SCRATCH_BG_BLOCKS.map((block) => (
        <div key={block.id} className={`scratch-mobile-bg__item scratch-mobile-bg__item--${block.id}`}>
          <Image
            src={block.src}
            alt=""
            width={block.width}
            height={block.height}
            unoptimized
            loading="lazy"
            draggable={false}
          />
        </div>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════
   Playful Instrument Cards (Live APIs + Toys)
   ════════════════════════════════════════════ */

interface DsnLinkItem {
  station: string;
  dish: string;
  targetCode: string;
  targetName: string;
  rtltSec: number;
  distanceKm: number;
  band: string | null;
  dataRateBps: number | null;
}

interface PlayfulFeedData {
  dsn: {
    updatedAt: number;
    links: DsnLinkItem[];
    stale?: boolean;
  } | null;
  solar: {
    updatedAt: number;
    kpIndex: number;
    kpHistory: number[];
    windSpeedKms: number;
    densityPcm3: number | null;
    level: "QUIET" | "UNSETTLED" | "ACTIVE" | "STORM";
    stale?: boolean;
  } | null;
  sky: {
    updatedAt: number;
    tempC: number;
    cloudCoverPct: number;
    windKmh: number;
    weatherLabel: string;
    sunriseIso: string;
    sunsetIso: string;
    nextSunriseIso: string;
    stale?: boolean;
  } | null;
}

interface PlayfulFeedStoreState {
  data: PlayfulFeedData | null;
  status: "loading" | "live" | "offline";
}

const PLAYFUL_STORAGE_KEY = "portfolio-playful-v1";
const PLAYFUL_POLL_MS = 5 * 60_000;
const PLAYFUL_RETRY_MS = 15_000;
const PLAYFUL_SERVER_SNAPSHOT: PlayfulFeedStoreState = { data: null, status: "loading" };

let playfulState: PlayfulFeedStoreState = PLAYFUL_SERVER_SNAPSHOT;
let playfulHydrated = false;
let playfulTimer = 0;
let playfulInflight = false;
let playfulVisibilityBound = false;
const playfulListeners = new Set<() => void>();

function emitPlayfulChange() {
  for (const listener of playfulListeners) {
    listener();
  }
}

function hydratePlayfulFromStorage() {
  if (playfulHydrated || typeof window === "undefined") return;
  playfulHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(PLAYFUL_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; data?: PlayfulFeedData };
    if (typeof parsed.savedAt === "number" && Date.now() - parsed.savedAt <= 60 * 60_000 && parsed.data) {
      playfulState = { data: parsed.data, status: "live" };
    }
  } catch {
    // Ignore malformed sessionStorage.
  }
}

function schedulePlayfulPoll(delayMs: number) {
  if (typeof window === "undefined" || playfulListeners.size === 0 || document.hidden) return;
  window.clearTimeout(playfulTimer);
  playfulTimer = window.setTimeout(() => {
    void refreshPlayfulFeed();
  }, delayMs);
}

async function refreshPlayfulFeed() {
  if (typeof window === "undefined" || playfulListeners.size === 0) return;
  if (document.hidden || playfulInflight) return;

  playfulInflight = true;
  window.clearTimeout(playfulTimer);

  try {
    const res = await fetch("/api/playful", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload: PlayfulFeedData = await res.json();
    playfulState = { data: payload, status: "live" };
    try {
      window.sessionStorage.setItem(
        PLAYFUL_STORAGE_KEY,
        JSON.stringify({ savedAt: Date.now(), data: payload }),
      );
    } catch {
      // Ignore quota errors.
    }
    emitPlayfulChange();
    schedulePlayfulPoll(PLAYFUL_POLL_MS);
  } catch {
    if (!playfulState.data && playfulState.status !== "offline") {
      playfulState = { data: null, status: "offline" };
      emitPlayfulChange();
    }
    schedulePlayfulPoll(PLAYFUL_RETRY_MS);
  } finally {
    playfulInflight = false;
  }
}

function handlePlayfulVisibilityChange() {
  if (typeof document === "undefined") return;
  if (document.hidden) {
    window.clearTimeout(playfulTimer);
  } else if (playfulListeners.size > 0) {
    void refreshPlayfulFeed();
  }
}

function subscribePlayful(listener: () => void) {
  hydratePlayfulFromStorage();
  const isFirst = playfulListeners.size === 0;
  playfulListeners.add(listener);

  if (typeof document !== "undefined" && !playfulVisibilityBound) {
    document.addEventListener("visibilitychange", handlePlayfulVisibilityChange);
    playfulVisibilityBound = true;
  }

  if (isFirst) {
    void refreshPlayfulFeed();
  }

  return () => {
    playfulListeners.delete(listener);
    if (playfulListeners.size === 0) {
      window.clearTimeout(playfulTimer);
      if (typeof document !== "undefined" && playfulVisibilityBound) {
        document.removeEventListener("visibilitychange", handlePlayfulVisibilityChange);
        playfulVisibilityBound = false;
      }
    }
  };
}

function getPlayfulSnapshot(): PlayfulFeedStoreState {
  return playfulState;
}

function getPlayfulServerSnapshot(): PlayfulFeedStoreState {
  return PLAYFUL_SERVER_SNAPSHOT;
}

/* ── 1. NASA Deep Space Network Live Monitor ── */
function formatSpaceDistanceKm(km: number): string {
  if (km >= 1_000_000_000) return `${(km / 1_000_000_000).toFixed(2)}B km`;
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(1)}M km`;
  if (km >= 1_000) return `${Math.round(km / 1_000).toLocaleString("en-US")}K km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

function formatRtlt(seconds: number): string {
  if (seconds >= 3600) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return `${h}h ${String(m).padStart(2, "0")}m`;
  }
  if (seconds >= 60) {
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    return `${m}m ${String(s).padStart(2, "0")}s`;
  }
  return `${seconds.toFixed(1)}s`;
}

function formatDataRate(bps: number | null): string {
  if (bps === null || !Number.isFinite(bps) || bps <= 0) return "CARRIER";
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} kbps`;
  return `${Math.round(bps)} bps`;
}

function DeepSpaceCell() {
  const feed = useSyncExternalStore(subscribePlayful, getPlayfulSnapshot, getPlayfulServerSnapshot);
  const [linkIndex, setLinkIndex] = useState(0);

  const links = feed.data?.dsn?.links ?? [];
  const activeIndex = links.length > 0 ? linkIndex % links.length : 0;
  const activeLink = links[activeIndex] ?? null;

  return (
    <section className="cell-info cell-dsn" aria-label="NASA Deep Space Network live antenna feed">
      <div className="cell-play__head">
        <span className="cell-eyebrow">NASA DSN / LIVE</span>
        <div className="cell-play__actions">
          {links.length > 0 && (
            <span className="cell-dsn__count">
              {String(activeIndex + 1).padStart(2, "0")}/{String(links.length).padStart(2, "0")}
            </span>
          )}
          <button
            type="button"
            className="cell-mini-btn"
            disabled={links.length <= 1}
            onClick={() => setLinkIndex((prev) => prev + 1)}
            aria-label="別の深宇宙アンテナへ切替"
          >
            NEXT
          </button>
        </div>
      </div>

      <div className="cell-dsn__target">
        <div className="cell-dsn__station">
          <span className={`cell-dsn__dot${activeLink ? " is-active" : ""}`} aria-hidden="true" />
          <span>{activeLink ? `${activeLink.station.toUpperCase()} · ${activeLink.dish}` : "SCANNING DISHES..."}</span>
        </div>
        <h3 className="cell-dsn__name">
          {activeLink ? activeLink.targetName : feed.status === "offline" ? "SIGNAL UNAVAILABLE" : "ACQUIRING TELEMETRY"}
        </h3>
      </div>

      <svg className="cell-dsn__beam" viewBox="0 0 220 28" aria-hidden="true">
        <line x1="12" y1="14" x2="208" y2="14" className="cell-dsn__line" />
        <circle cx="12" cy="14" r="3" className="cell-dsn__earth-node" />
        <circle cx="208" cy="14" r="3" className="cell-dsn__probe-node" />
        {activeLink && <circle cx="110" cy="14" r="2.2" className="cell-dsn__pulse-node" />}
      </svg>

      <div className="cell-dsn__metrics">
        <span>
          <small>DISTANCE</small>
          {activeLink ? formatSpaceDistanceKm(activeLink.distanceKm) : "—"}
        </span>
        <span>
          <small>LIGHT TIME</small>
          {activeLink ? formatRtlt(activeLink.rtltSec) : "—"}
        </span>
        <span>
          <small>{activeLink?.band ? `${activeLink.band}-BAND` : "DOWNLINK"}</small>
          {activeLink ? formatDataRate(activeLink.dataRateBps) : "—"}
        </span>
      </div>
    </section>
  );
}

/* ── 2. NOAA Space Weather & Aurora Monitor ── */
function SolarWeatherCell({
  auroraEnabled,
  onAuroraToggle,
}: {
  auroraEnabled: boolean;
  onAuroraToggle?: () => void;
}) {
  const feed = useSyncExternalStore(subscribePlayful, getPlayfulSnapshot, getPlayfulServerSnapshot);
  const solar = feed.data?.solar ?? null;
  const kpValue = solar ? solar.kpIndex : null;
  const kpLitBars = kpValue !== null ? Math.max(1, Math.min(9, Math.round(kpValue))) : 0;
  const history = solar?.kpHistory ?? [];

  const sparkPoints = history
    .map((val, idx) => {
      const x = history.length > 1 ? (idx / (history.length - 1)) * 100 : 50;
      const y = 22 - (Math.min(9, Math.max(0, val)) / 9) * 18;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <section className="cell-info cell-solar" aria-label="NOAA live solar wind and aurora geomagnetic index">
      <div className="cell-play__head">
        <span className="cell-eyebrow">SOLAR / AURORA</span>
        <button
          type="button"
          className={`cell-mini-btn${auroraEnabled ? " is-active" : ""}`}
          aria-pressed={auroraEnabled}
          onClick={onAuroraToggle}
          aria-label="背景オーロラの表示を切替"
        >
          {auroraEnabled ? "AURORA ON" : "AURORA OFF"}
        </button>
      </div>

      <div className="cell-solar__hero">
        <div className="cell-solar__wind">
          <small>SOLAR WIND</small>
          <strong>{solar ? `${Math.round(solar.windSpeedKms)}` : "—"} <span>km/s</span></strong>
        </div>
        <div className="cell-solar__kp-badge">
          <small>{solar ? solar.level : "LIVE"}</small>
          <strong>{kpValue !== null ? `Kp ${kpValue.toFixed(1)}` : "—"}</strong>
        </div>
      </div>

      <div className="cell-solar__bars" aria-label="Kp geomagnetic scale from 1 to 9">
        {Array.from({ length: 9 }, (_, i) => {
          const barIndex = i + 1;
          const isLit = kpLitBars >= barIndex;
          const isHigh = barIndex >= 5;
          return (
            <span
              key={barIndex}
              className={`cell-solar__bar${isLit ? " is-lit" : ""}${isLit && isHigh ? " is-storm" : ""}`}
            />
          );
        })}
      </div>

      {history.length > 1 && (
        <svg className="cell-solar__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={sparkPoints} fill="none" stroke="rgba(212, 180, 119, 0.72)" strokeWidth="1.2" />
        </svg>
      )}

      <div className="cell-solar__footer">
        <span>NOAA SWPC REALTIME</span>
        <span>{solar?.densityPcm3 !== null && solar?.densityPcm3 !== undefined ? `${solar.densityPcm3.toFixed(1)} p/cm³` : "GEOMAGNETIC"}</span>
      </div>
    </section>
  );
}

/* ── 3. Tokyo Sky Light, Golden Hour & Moon ── */
const LUNAR_SYNODIC_DAYS = 29.530588853;
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

function getCompactMoon(targetMs: number): { label: string; illum: number } {
  const age = (((targetMs - KNOWN_NEW_MOON_MS) / 86_400_000) % LUNAR_SYNODIC_DAYS + LUNAR_SYNODIC_DAYS) % LUNAR_SYNODIC_DAYS;
  const cycle = age / LUNAR_SYNODIC_DAYS;
  const illum = Math.round(((1 - Math.cos(2 * Math.PI * cycle)) / 2) * 100);
  if (cycle < 0.04 || cycle >= 0.96) return { label: "新月", illum };
  if (cycle < 0.22) return { label: "三日月", illum };
  if (cycle < 0.28) return { label: "上弦", illum };
  if (cycle < 0.46) return { label: "十三夜", illum };
  if (cycle < 0.54) return { label: "満月", illum };
  if (cycle < 0.72) return { label: "更待", illum };
  if (cycle < 0.78) return { label: "下弦", illum };
  return { label: "有明", illum };
}

function formatDurationShort(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function SkyLightCell() {
  const feed = useSyncExternalStore(subscribePlayful, getPlayfulSnapshot, getPlayfulServerSnapshot);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [offsetHours, setOffsetHours] = useState(0);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setNowMs(Date.now()));
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, []);

  const sky = feed.data?.sky ?? null;
  const simMs = nowMs !== null ? nowMs + offsetHours * 3_600_000 : null;
  const moon = simMs !== null ? getCompactMoon(simMs) : null;

  let countdownLabel = "SOLAR WINDOW";
  let countdownValue = "—";
  let sunProgress = 0.5;
  let isDaylight = false;

  if (sky && simMs !== null) {
    const riseMs = Date.parse(sky.sunriseIso);
    const setMs = Date.parse(sky.sunsetIso);
    const nextRiseMs = Date.parse(sky.nextSunriseIso);
    const goldenStartMs = setMs - 45 * 60_000;

    if (simMs < riseMs) {
      countdownLabel = "UNTIL SUNRISE";
      countdownValue = formatDurationShort(riseMs - simMs);
      sunProgress = 0;
    } else if (simMs < goldenStartMs) {
      isDaylight = true;
      countdownLabel = "GOLDEN HOUR IN";
      countdownValue = formatDurationShort(goldenStartMs - simMs);
      sunProgress = Math.min(1, Math.max(0, (simMs - riseMs) / Math.max(1, setMs - riseMs)));
    } else if (simMs < setMs) {
      isDaylight = true;
      countdownLabel = "GOLDEN HOUR · SUNSET";
      countdownValue = formatDurationShort(setMs - simMs);
      sunProgress = Math.min(1, Math.max(0, (simMs - riseMs) / Math.max(1, setMs - riseMs)));
    } else {
      countdownLabel = "NEXT SUNRISE";
      countdownValue = formatDurationShort((nextRiseMs > simMs ? nextRiseMs : simMs + 3_600_000) - simMs);
      sunProgress = 1;
    }
  }

  const sunX = 12 + sunProgress * 196;
  const sunY = isDaylight ? 28 - Math.sin(sunProgress * Math.PI) * 20 : 30;

  return (
    <section className="cell-info cell-sky" aria-label="Tokyo real-time sky condition and golden hour monitor">
      <div className="cell-play__head">
        <span className="cell-eyebrow">TOKYO / SKY</span>
        <div className="cell-play__actions">
          {offsetHours !== 0 && (
            <button type="button" className="cell-mini-btn" onClick={() => setOffsetHours(0)}>
              NOW
            </button>
          )}
          <button
            type="button"
            className="cell-mini-btn"
            onClick={() => setOffsetHours((prev) => (prev + 2) % 24)}
            aria-label="太陽時刻を2時間進めてプレビュー"
          >
            +2H
          </button>
        </div>
      </div>

      <div className="cell-sky__hero">
        <small>{countdownLabel}{offsetHours !== 0 ? ` (+${offsetHours}H)` : ""}</small>
        <strong>{countdownValue}</strong>
      </div>

      <svg className="cell-sky__arc" viewBox="0 0 220 34" aria-hidden="true">
        <line x1="8" y1="28" x2="212" y2="28" className="cell-sky__horizon" />
        <path d="M 12 28 Q 110 -8 208 28" className="cell-sky__path" />
        <circle cx={sunX} cy={sunY} r="3.4" className={`cell-sky__sun${isDaylight ? " is-day" : ""}`} />
      </svg>

      <div className="cell-sky__metrics">
        <span>
          <small>{sky ? sky.weatherLabel : "WEATHER"}</small>
          {sky ? `${sky.tempC.toFixed(1)}°C` : "—"}
        </span>
        <span>
          <small>CLOUD / WIND</small>
          {sky ? `${Math.round(sky.cloudCoverPct)}% · ${Math.round(sky.windKmh)}km/h` : "—"}
        </span>
        <span>
          <small>MOON</small>
          {moon ? `${moon.label} ${moon.illum}%` : "—"}
        </span>
      </div>
    </section>
  );
}

/* ── 4. 8x8 Conway's Game of Life Matrix ── */
const LIFE_STORAGE_KEY = "portfolio-life-matrix-v1";
const LIFE_PRESETS: Record<"r" | "glider", readonly number[]> = {
  r: [
    0, 1, 1, 1, 1, 1, 0, 0,
    0, 1, 0, 0, 0, 0, 1, 0,
    0, 1, 0, 0, 0, 0, 1, 0,
    0, 1, 1, 1, 1, 1, 0, 0,
    0, 1, 0, 1, 0, 0, 0, 0,
    0, 1, 0, 0, 1, 0, 0, 0,
    0, 1, 0, 0, 0, 1, 0, 0,
    1, 0, 0, 0, 0, 0, 1, 0,
  ],
  glider: [
    0, 1, 0, 0, 0, 0, 0, 0,
    0, 0, 1, 0, 0, 0, 0, 0,
    1, 1, 1, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 1, 1, 0,
    0, 0, 0, 0, 0, 1, 1, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 1, 1, 1, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
};

interface LifeStoreSnapshot {
  cells: readonly number[];
  generation: number;
}

const LIFE_SERVER_SNAPSHOT: LifeStoreSnapshot = { cells: LIFE_PRESETS.glider, generation: 0 };
let lifeSnapshot: LifeStoreSnapshot = LIFE_SERVER_SNAPSHOT;
let lifeHydrated = false;
const lifeListeners = new Set<() => void>();

function emitLifeChange() {
  try {
    window.sessionStorage.setItem(LIFE_STORAGE_KEY, JSON.stringify(lifeSnapshot));
  } catch {
    // Ignore quota issues.
  }
  for (const listener of lifeListeners) {
    listener();
  }
}

function subscribeLife(listener: () => void) {
  if (!lifeHydrated && typeof window !== "undefined") {
    lifeHydrated = true;
    try {
      const raw = window.sessionStorage.getItem(LIFE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { cells?: unknown; generation?: unknown };
        if (
          Array.isArray(parsed.cells) &&
          parsed.cells.length === 64 &&
          parsed.cells.every((v) => v === 0 || v === 1) &&
          typeof parsed.generation === "number"
        ) {
          lifeSnapshot = { cells: parsed.cells, generation: parsed.generation };
        }
      }
    } catch {
      // Ignore malformed sessionStorage.
    }
  }
  lifeListeners.add(listener);
  return () => {
    lifeListeners.delete(listener);
  };
}

function getLifeSnapshot(): LifeStoreSnapshot {
  return lifeSnapshot;
}

function getLifeServerSnapshot(): LifeStoreSnapshot {
  return LIFE_SERVER_SNAPSHOT;
}

function toggleLifeCell(index: number) {
  const next = lifeSnapshot.cells.slice();
  next[index] = next[index] ? 0 : 1;
  lifeSnapshot = { cells: next, generation: lifeSnapshot.generation };
  emitLifeChange();
}

function applyLifePreset(key: keyof typeof LIFE_PRESETS) {
  lifeSnapshot = { cells: LIFE_PRESETS[key], generation: 0 };
  emitLifeChange();
}

function clearLifeGrid() {
  lifeSnapshot = { cells: new Array<number>(64).fill(0), generation: 0 };
  emitLifeChange();
}

function stepLifeGeneration() {
  const curr = lifeSnapshot.cells;
  const next = new Array<number>(64).fill(0);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = (x + dx + 8) % 8;
          const ny = (y + dy + 8) % 8;
          neighbors += curr[ny * 8 + nx] ?? 0;
        }
      }
      const idx = y * 8 + x;
      const alive = curr[idx] === 1;
      next[idx] = alive ? (neighbors === 2 || neighbors === 3 ? 1 : 0) : neighbors === 3 ? 1 : 0;
    }
  }
  lifeSnapshot = { cells: next, generation: lifeSnapshot.generation + 1 };
  emitLifeChange();
}

function LifeMatrixCell() {
  const state = useSyncExternalStore(subscribeLife, getLifeSnapshot, getLifeServerSnapshot);
  const [running, setRunning] = useState(false);
  const litCount = state.cells.reduce((sum, v) => sum + v, 0);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      stepLifeGeneration();
    }, 360);
    return () => window.clearInterval(timer);
  }, [running]);

  return (
    <section className="cell-info cell-life" aria-label="Interactive 8 by 8 Conway Game of Life matrix">
      <div className="cell-play__head">
        <span className="cell-eyebrow">8×8 LIFE</span>
        <div className="cell-play__actions">
          <button
            type="button"
            className={`cell-mini-btn${running ? " is-active" : ""}`}
            aria-pressed={running}
            onClick={() => setRunning((prev) => !prev)}
          >
            {running ? "STOP" : "PLAY"}
          </button>
          <button type="button" className="cell-mini-btn" onClick={stepLifeGeneration} aria-label="1世代進める">
            STEP
          </button>
          <button type="button" className="cell-mini-btn" onClick={() => applyLifePreset("glider")} aria-label="グライダーを配置">
            GLD
          </button>
          <button type="button" className="cell-mini-btn" onClick={() => applyLifePreset("r")} aria-label="Rを配置">
            R
          </button>
          <button
            type="button"
            className="cell-mini-btn"
            onClick={() => {
              setRunning(false);
              clearLifeGrid();
            }}
            aria-label="すべて消去"
          >
            CLR
          </button>
        </div>
      </div>

      <div className="cell-life__board" role="group" aria-label="ライフゲームキャンバス">
        {state.cells.map((lit, index) => (
          <button
            key={index}
            type="button"
            className={`cell-life__pixel${lit ? " is-lit" : ""}`}
            aria-pressed={Boolean(lit)}
            aria-label={`Cell ${Math.floor(index / 8) + 1}-${(index % 8) + 1}`}
            onClick={() => toggleLifeCell(index)}
          />
        ))}
      </div>

      <div className="cell-life__footer">
        <span>GEN {String(state.generation).padStart(2, "0")}</span>
        <span>{String(litCount).padStart(2, "0")} / 64 ALIVE</span>
      </div>
    </section>
  );
}

/* ── 5. Ambient 4x4 Step Sequencer ── */
const SEQ_PITCHES = [
  { label: "D5", freq: 587.33 },
  { label: "A4", freq: 440.0 },
  { label: "F#4", freq: 369.99 },
  { label: "D4", freq: 293.66 },
] as const;

const SEQ_INITIAL_GRID: boolean[][] = [
  [false, false, true, false],
  [true, false, false, false],
  [false, true, false, false],
  [false, false, false, true],
];

let sharedSeqCtx: AudioContext | null = null;

function triggerMarimbaTone(freq: number) {
  if (typeof window === "undefined") return;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  if (!sharedSeqCtx || sharedSeqCtx.state === "closed") {
    sharedSeqCtx = new AudioCtor();
  }
  const ctx = sharedSeqCtx;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.13, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
  gain.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, now);

  const over = ctx.createOscillator();
  over.type = "sine";
  over.frequency.setValueAtTime(freq * 2, now);

  const overGain = ctx.createGain();
  overGain.gain.setValueAtTime(0.2, now);
  overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

  osc.connect(gain);
  over.connect(overGain);
  overGain.connect(gain);

  osc.start(now);
  over.start(now);
  osc.stop(now + 0.82);
  over.stop(now + 0.38);
}

function SynthSeqCell() {
  const [grid, setGrid] = useState<boolean[][]>(() => SEQ_INITIAL_GRID.map((row) => row.slice()));
  const [playing, setPlaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const gridRef = useRef(grid);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    if (!playing) return;
    let cursor = 0;
    const tick = () => {
      const col = cursor % 4;
      cursor += 1;
      setStepIndex(col);
      const currentGrid = gridRef.current;
      for (let r = 0; r < SEQ_PITCHES.length; r++) {
        if (currentGrid[r]?.[col]) {
          triggerMarimbaTone(SEQ_PITCHES[r].freq);
        }
      }
    };
    const raf = window.requestAnimationFrame(tick);
    const interval = window.setInterval(tick, 420);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, [playing]);

  const toggleStep = (row: number, col: number) => {
    setGrid((prev) => {
      const next = prev.map((r) => r.slice());
      const nextVal = !next[row][col];
      next[row][col] = nextVal;
      if (nextVal) {
        triggerMarimbaTone(SEQ_PITCHES[row].freq);
      }
      return next;
    });
  };

  const randomizeGrid = () => {
    setGrid(
      SEQ_PITCHES.map(() =>
        Array.from({ length: 4 }, () => Math.random() < 0.34),
      ),
    );
  };

  const clearGrid = () => {
    setPlaying(false);
    setGrid(SEQ_PITCHES.map(() => [false, false, false, false]));
  };

  return (
    <section className="cell-info cell-seq" aria-label="4-step ambient synthesizer sequencer">
      <div className="cell-play__head">
        <span className="cell-eyebrow">AMBIENT / SEQ</span>
        <div className="cell-play__actions">
          <button
            type="button"
            className={`cell-mini-btn${playing ? " is-active" : ""}`}
            aria-pressed={playing}
            onClick={() => setPlaying((prev) => !prev)}
          >
            {playing ? "STOP" : "PLAY"}
          </button>
          <button type="button" className="cell-mini-btn" onClick={randomizeGrid} aria-label="ランダムパターンを生成">
            RAND
          </button>
          <button type="button" className="cell-mini-btn" onClick={clearGrid} aria-label="パターンを消去">
            CLR
          </button>
        </div>
      </div>

      <div className="cell-seq__grid" role="group" aria-label="4×4 ステップシーケンサー">
        {SEQ_PITCHES.map((pitch, rIdx) => (
          <div key={pitch.label} className="cell-seq__row">
            <span className="cell-seq__note">{pitch.label}</span>
            {grid[rIdx].map((active, cIdx) => {
              const isHead = playing && stepIndex === cIdx;
              return (
                <button
                  key={`${pitch.label}-${cIdx}`}
                  type="button"
                  className={`cell-seq__pad${active ? " is-lit" : ""}${isHead ? " is-head" : ""}`}
                  aria-pressed={active}
                  aria-label={`${pitch.label} step ${cIdx + 1}`}
                  onClick={() => toggleStep(rIdx, cIdx)}
                />
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
