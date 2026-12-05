import type { ReactNode } from "react";

export type ScratchStats = {
  views: number;
  loves: number;
  favorites: number;
  remixes: number;
};

export type ProjectItem = {
  type: "project";
  id: string;
  title: string;
  description: string;
  photoSettings?: string;
  scratchStats?: ScratchStats;
  image: string;
  /** Optional additional images for multi-image works. */
  images?: string[];
  /** Optional looping MP4 video shown when opening the work detail. */
  video?: string;
  tags: { label: string; color: string }[];
  category: string;
  link: string;
  blenderTabOnly?: boolean;
  photoTabOnly?: boolean;
  scratchTabOnly?: boolean;
};

export type SocialLinkItem = {
  type: "socialLink";
  id: string;
  name: string;
  handle: string;
  url: string;
  icon: ReactNode;
  images?: string[];
};

export type GridPlacement = {
  /** Registry key for rendering when this placement is a duplicate instance. */
  itemId?: string;
  id: string;
  column: number;
  row: number;
  columnSpan?: number;
  rowSpan?: number;
};

export type StatItem = { type: "stat"; number: string; label: string };
export type SectionCardItem = {
  type: "section";
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  count?: string;
};
export type SpacerItem = {
  type: "spacer";
  variant: "orbit" | "diamond" | "rings" | "grid" | "radial";
};
export type InfoItem = {
  type:
    | "about"
    | "specs"
    | "skills"
    | "apps"
    | "visualizer"
    | "quote"
    | "brand"
    | "empty"
    | "countdown"
    | "iss"
    | "creativeFocus"
    | "journey"
    | "archiveStats"
    | "deepSpace"
    | "solarWeather"
    | "skyLight"
    | "lifeMatrix"
    | "synthSeq";
};

export type ScratchBlockItem = {
  type: "scratchBlock";
  id: string;
  badge: string;
  title: string;
  description: string;
  src: string;
  width: number;
  height: number;
  accent: "coral" | "gold" | "blue" | "emerald" | "violet";
  size?: "script" | "mini";
};

export type GridItem = ProjectItem | SocialLinkItem | StatItem | SectionCardItem | SpacerItem | InfoItem | ScratchBlockItem;
