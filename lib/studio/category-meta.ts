import {
  Coffee,
  Compass,
  Hotel,
  MapPin,
  ShoppingBag,
  Sparkles,
  Trees,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { GeoCategory } from "@/types/schema";

export const categoryMeta: Record<
  GeoCategory,
  { label: string; icon: LucideIcon; color: string; bg: string }
> = {
  attraction: {
    label: "景点",
    icon: MapPin,
    color: "text-clay",
    bg: "bg-clay/10",
  },
  restaurant: {
    label: "餐厅",
    icon: UtensilsCrossed,
    color: "text-amber-700 dark:text-amber-500",
    bg: "bg-amber-500/10",
  },
  cafe: {
    label: "咖啡",
    icon: Coffee,
    color: "text-amber-700 dark:text-amber-500",
    bg: "bg-amber-500/10",
  },
  hotel: {
    label: "住宿",
    icon: Hotel,
    color: "text-sky",
    bg: "bg-sky/10",
  },
  nature: {
    label: "自然",
    icon: Trees,
    color: "text-moss",
    bg: "bg-moss/10",
  },
  shopping: {
    label: "购物",
    icon: ShoppingBag,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-500/10",
  },
  transit: {
    label: "交通",
    icon: Compass,
    color: "text-muted-foreground",
    bg: "bg-muted",
  },
  wishlist: {
    label: "心愿",
    icon: Sparkles,
    color: "text-clay",
    bg: "bg-clay/10",
  },
};
