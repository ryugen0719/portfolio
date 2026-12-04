"use client";

import Image from "next/image";
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { GridItem, ProjectItem, ScratchBlockItem, SectionCardItem, SocialLinkItem } from "../types";
import { favoriteApps, pcSpecs, projects, skills } from "../data";
import { imageBlurPlaceholders, imageDimensions } from "../image-placeholders";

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
  presentation = "canvas",
  spotlightOn = false,
  onSpotlightToggle,
}: {
  item: GridItem;
  imageSizes: string;
  onProjectSelect: (project: ProjectItem, trigger: HTMLButtonElement) => void;
  audioAnalyser: AnalyserNode | null;
  soundEnabled: boolean;
  audioLabel?: string;
  onAudioToggle?: () => void;
  brandVariant?: string;
  presentation?: "canvas" | "list";
  spotlightOn?: boolean;
  onSpotlightToggle?: () => void;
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
    case "status":
      return <StatusCell isOn={spotlightOn} onToggle={onSpotlightToggle} presentation={presentation} />;
    case "countdown":
      return <CountdownCell />;
    case "iss":
      return <ISSPositionCell />;
    case "quote":
      return <QuoteCell />;
    case "section":
      return <SectionCardCell item={item} />;
    case "scratchBlock":
      return <ScratchBlockCell item={item} onSelect={onProjectSelect} presentation={presentation} />;
    case "creativeFocus":
      return <CreativeFocusCell />;
    case "journey":
      return <JourneyCell />;
    case "archiveStats":
      return <ArchiveStatsCell />;
    case "brand":
      return <BrandCell variant={brandVariant ?? "all"} />;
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

/* ── Status ── */
function StatusCell({
  isOn,
  onToggle,
  presentation,
}: {
  isOn: boolean;
  onToggle?: () => void;
  presentation: "canvas" | "list";
}) {
  if (presentation === "list") return null;

  return (
    <button
      type="button"
      className={`cell-info cell-status cell-switch${isOn ? " is-on" : ""}`}
      aria-pressed={isOn}
      aria-label={isOn ? "ライトを消す" : "ライトを点ける"}
      onClick={onToggle}
    >
      <span className="cell-switch__heading">
        <span>DARKROOM / 01</span>
        <span className="cell-switch__state"><i aria-hidden="true" />{isOn ? "ON" : "OFF"}</span>
      </span>
      <span className="cell-switch__plate" aria-hidden="true">
        <span className="cell-switch__screw cell-switch__screw--top" />
        <span className="cell-switch__screw cell-switch__screw--bottom" />
        <span className={`cell-switch__rocker${isOn ? " is-on" : ""}`}>
          <span className="cell-switch__rocker-mark">I</span>
          <span className="cell-switch__rocker-indicator" />
          <span className="cell-switch__rocker-mark">O</span>
        </span>
      </span>
      <span className="cell-switch__label">{isOn ? "LIGHT ON" : "LIGHT OFF"}</span>
      <span className="cell-switch__hint">{isOn ? "PRESS TO RESTORE · ESC" : "PRESS TO EXPLORE"}</span>
    </button>
  );
}

function ISSPositionCell() {
  const [iss, setIss] = useState<{
    position: { latitude: number; longitude: number; altitude: number; velocity: number; timestamp: number } | null;
    status: "loading" | "live" | "offline";
  }>({ position: null, status: "loading" });

  useEffect(() => {
    let active = true;
    let timer = 0;

    const refreshPosition = async () => {
      try {
        const response = await fetch("/api/iss", { cache: "no-store" });
        if (!response.ok) throw new Error("ISS position unavailable");
        const data: { latitude: number; longitude: number; altitude: number; velocity: number; timestamp: number } = await response.json();
        if (
          !Number.isFinite(data.latitude) || data.latitude < -90 || data.latitude > 90 ||
          !Number.isFinite(data.longitude) || data.longitude < -180 || data.longitude > 180 ||
          !Number.isFinite(data.altitude) || data.altitude <= 0 ||
          !Number.isFinite(data.velocity) || data.velocity <= 0 ||
          !Number.isFinite(data.timestamp) || data.timestamp <= 0
        ) {
          throw new Error("Invalid ISS position");
        }
        if (active) setIss({ position: data, status: "live" });
      } catch {
        if (active) setIss((current) => ({ ...current, status: "offline" }));
      } finally {
        if (active) timer = window.setTimeout(refreshPosition, 5000);
      }
    };

    void refreshPosition();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const latitude = iss.position?.latitude;
  const longitude = iss.position?.longitude;
  const formatCoordinate = (value: number | undefined, positive: string, negative: string) =>
    value === undefined ? "—" : `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

  return (
    <section className="cell-info cell-iss" aria-label="International Space Station position">
      <div className="cell-iss__eyebrow">
        <span>ISS / LIVE POSITION</span>
        <span className={`cell-iss__state${iss.status === "live" ? " is-live" : ""}`}>
          <i aria-hidden="true" />{iss.status === "live" ? "LIVE" : iss.status === "loading" ? "SEARCHING" : "NO SIGNAL"}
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
      {iss.position && (
        <div className="cell-iss__telemetry">
          <span><small>ALTITUDE</small>{iss.position.altitude.toFixed(1)} km</span>
          <span><small>VELOCITY</small>{Math.round(iss.position.velocity).toLocaleString("en-US")} km/h</span>
        </div>
      )}
      <div className="cell-iss__footnote">
        {iss.position ? (
          <time dateTime={new Date(iss.position.timestamp * 1000).toISOString()}>
            UPDATED {new Date(iss.position.timestamp * 1000).toISOString().slice(11, 19)} UTC · 5 SEC
          </time>
        ) : (
          "EARTH ORBIT · REFRESHES EVERY 5 SEC"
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
function BrandCell({ variant }: { variant: string }) {
  return (
    <div className={`brand-cell brand-cell--${variant}`}>
      <div className="brand-cell__logo">
        <Image src="/Logo.jpg" alt="Ryugen Logo" width={150} height={150} sizes="150px" style={{ objectFit: "cover" }} draggable={false} />
      </div>
      <div className="brand-cell__copy">
        <span className="cell-eyebrow">DESIGN / CODE / IMAGE</span>
        <h1>RYUGEN</h1>
        <p>Creative Developer</p>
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

/* ── Scratch Block Script Card ── */
function ScratchBlockCell({
  item,
  onSelect,
  presentation,
}: {
  item: ScratchBlockItem;
  onSelect: (project: ProjectItem, trigger: HTMLButtonElement) => void;
  presentation: "canvas" | "list";
}) {
  const handleSelect = (event: React.MouseEvent<HTMLButtonElement>) => {
    const previewProject: ProjectItem = {
      type: "project",
      id: item.id,
      title: item.title,
      description: item.description,
      image: item.src,
      tags: [
        { label: "Scratch", color: "orange" },
        { label: item.badge, color: "cyan" },
      ],
      category: "Scratch Script",
      link: "#",
    };
    onSelect(previewProject, event.currentTarget);
  };

  return (
    <button
      type="button"
      className={`cell-scratch-block cell-scratch-block--${item.accent}${presentation === "list" ? " cell-scratch-block--list" : ""}`}
      aria-label={`${item.title}: ${item.description}（拡大表示）`}
      onClick={handleSelect}
    >
      <div className="cell-scratch-block__header">
        <span className="cell-scratch-block__badge">
          <span className="cell-scratch-block__badge-dot" aria-hidden="true" />
          <span>{item.badge}</span>
        </span>
        <span className="cell-scratch-block__zoom">ZOOM ↗</span>
      </div>
      <div className="cell-scratch-block__stage">
        <Image
          src={item.src}
          alt={item.title}
          width={item.width}
          height={item.height}
          unoptimized
          loading="lazy"
          draggable={false}
        />
      </div>
      <div className="cell-scratch-block__footer">
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
    </button>
  );
}
