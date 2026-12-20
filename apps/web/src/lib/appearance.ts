import {
  Baby,
  BookOpen,
  Bus,
  Car,
  Cat,
  Coffee,
  Dog,
  Droplet,
  Dumbbell,
  Film,
  Flower,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  House,
  Moon,
  Music,
  PartyPopper,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Rocket,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Smile,
  Star,
  Sun,
  Tag,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { IconName } from "lucide-react/dynamic";

/** The icons a category can use. Keys are Lucide icon names, as stored in the database. */
export const CATEGORY_ICONS = {
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  utensils: Utensils,
  coffee: Coffee,
  house: House,
  zap: Zap,
  droplet: Droplet,
  wifi: Wifi,
  smartphone: Smartphone,
  car: Car,
  fuel: Fuel,
  bus: Bus,
  plane: Plane,
  "heart-pulse": HeartPulse,
  pill: Pill,
  dumbbell: Dumbbell,
  shirt: Shirt,
  scissors: Scissors,
  baby: Baby,
  dog: Dog,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  film: Film,
  music: Music,
  "gamepad-2": Gamepad2,
  "party-popper": PartyPopper,
  gift: Gift,
  wrench: Wrench,
  receipt: Receipt,
  wallet: Wallet,
  "piggy-bank": PiggyBank,
  tag: Tag,
  // Person-friendly picks for user avatars.
  smile: Smile,
  cat: Cat,
  star: Star,
  heart: Heart,
  sun: Sun,
  moon: Moon,
  flower: Flower,
  rocket: Rocket,
} satisfies Partial<Record<IconName, LucideIcon>>;

export type CategoryIcon = keyof typeof CATEGORY_ICONS;

export const CATEGORY_COLORS = [
  "#64748b",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export function isCategoryIcon(name: string | null): name is CategoryIcon {
  return name !== null && name in CATEGORY_ICONS;
}

export function isCategoryColor(value: string | null): value is CategoryColor {
  return CATEGORY_COLORS.some((color) => color === value);
}
