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
export type SpacerItem = {
  type: "spacer";
  variant: "orbit" | "diamond" | "rings" | "grid" | "radial";
};
export type InfoItem = {
  type: "about" | "specs" | "skills" | "apps" | "visualizer" | "status" | "quote" | "brand" | "empty" | "countdown" | "iss";
};

export type GridItem = ProjectItem | SocialLinkItem | StatItem | SpacerItem | InfoItem;
