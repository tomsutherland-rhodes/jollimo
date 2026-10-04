import type { Event } from "@/lib/types";
import { EVENT_TYPES } from "@/lib/knowledge";

// How an event looks. One emoji and one header. Six ready-made headers so nothing is ever bare.

export const ICONS = [
  "🎂", "🎈", "🎉", "🥂", "🍰", "🎁",
  "🔥", "🥩", "🌭", "🍻", "🍷", "☀️",
  "🎪", "🎟️", "🎗️", "🤝", "💛", "🌳",
  "📸", "🎓", "👨‍👩‍👧‍👦", "🏡", "✈️", "🚌",
  "💍", "💐", "🕊️", "🎭", "🎤", "🎶",
  "🏆", "⛵", "🏃", "🏏", "⚽", "🎯",
];

export interface Preset {
  key: string;
  name: string;
  css: string; // a background
}

export const PRESETS: Preset[] = [
  { key: "clay", name: "Clay", css: "linear-gradient(135deg, #c9865f 0%, #a85f3c 100%)" },
  { key: "moss", name: "Moss", css: "linear-gradient(135deg, #5f7f5a 0%, #2f4f3b 100%)" },
  { key: "sea", name: "Sea", css: "linear-gradient(135deg, #4a7d8c 0%, #23505e 100%)" },
  { key: "honey", name: "Honey", css: "linear-gradient(135deg, #e3b65a 0%, #b7842b 100%)" },
  { key: "dusk", name: "Dusk", css: "linear-gradient(135deg, #7b6a8e 0%, #3f3552 100%)" },
  { key: "linen", name: "Linen", css: "repeating-linear-gradient(45deg, #ebe4d6 0 10px, #e2dacb 10px 20px)" },
];

export function iconFor(e: Pick<Event, "icon" | "type">): string {
  return e.icon || EVENT_TYPES[e.type]?.icon || "🎈";
}

// What to paint across the top. A photo URL, a preset's gradient, or the type's default preset.
export function headerStyle(e: Pick<Event, "header" | "type" | "headerFocus">): { background: string; isPhoto: boolean } {
  const h = e.header ?? ""; // an event from before the column existed has none
  if (h.startsWith("http") || h.startsWith("/")) {
    const focus = Math.min(100, Math.max(0, e.headerFocus ?? 50));
    return { background: `url("${h}") center ${focus}% / cover no-repeat`, isPhoto: true };
  }
  const key = h.startsWith("preset:") ? h.slice(7) : DEFAULT_PRESET[e.type] ?? "linen";
  const p = PRESETS.find((x) => x.key === key) ?? PRESETS[PRESETS.length - 1];
  return { background: p.css, isPhoto: false };
}

const DEFAULT_PRESET: Record<string, string> = {
  birthday: "honey",
  braai: "clay",
  fundraiser: "moss",
  reunion: "sea",
  wedding: "linen",
  competition: "sea",
  trip: "dusk",
  conference: "moss",
  show: "dusk",
};
