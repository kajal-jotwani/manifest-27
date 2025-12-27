import React from 'react';

export enum Category {
  FITNESS = 'fitness',
  CAREER = 'career',
  TRAVEL = 'travel',
  WELLNESS = 'wellness',
  AESTHETIC = 'aesthetic'
}

// Added TemplateType to support vision board layout templates in constants.tsx
export enum TemplateType {
  DREAMER = 'DREAMER',
  HUSTLER = 'HUSTLER',
  ZEN = 'ZEN',
  SCRAPBOOK = 'SCRAPBOOK',
  AURA = 'AURA'
}

// Added TemplateSlot to define layout areas for templates in constants.tsx
export interface TemplateSlot {
  id: number;
  className: string;
}

export type ItemType = 'image' | 'text';

export interface VisionItem {
  id: string;
  type: ItemType;
  url?: string;
  content?: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  zIndex: number;
  backgroundColor?: string;
}

export interface Quote {
  text: string;
  author: string;
}

export interface CanvasBg {
  id: string;
  name: string;
  className: string;
  style?: React.CSSProperties;
}

