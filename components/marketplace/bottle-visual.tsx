import Image from "next/image";
import { Wine } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WineTypeCode } from "@/lib/api";
import { WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { wineTypeVisual } from "./config";

/**
 * Visuel d'une annonce : la première photo du vendeur quand il y en a une,
 * sinon un dégradé selon la nature du vin (jamais de photo d'illustration).
 * `wineType` absent : nature encore inconnue (bouteille de cave sans couleur).
 */
export function BottleVisual({
  wineType,
  image,
  alt,
  className,
}: {
  wineType: WineTypeCode | null;
  image?: string;
  alt?: string;
  className?: string;
}) {
  if (image) {
    return (
      <div className={cn("relative w-full h-44 bg-paper-deep", className)}>
        <Image src={image} alt={alt ?? ""} fill unoptimized sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
      </div>
    );
  }

  const cfg = wineType ? wineTypeVisual[wineType] : null;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "w-full h-44 bg-gradient-to-b flex flex-col items-center justify-center gap-2",
        cfg ? cfg.gradient : "from-paper-deep via-paper-deep to-paper-deep",
        className,
      )}
    >
      <Wine className={cn("w-14 h-14", cfg ? cfg.iconColor : "text-status-stable/60")} />
      <div className="flex items-center gap-1.5">
        <div className={cn("w-1.5 h-1.5 rounded-full", cfg ? cfg.dot : "bg-status-stable")} />
        <span className="label font-mono text-muted-foreground">
          {wineType ? WINE_TYPE_LABELS[wineType] : "Vin"}
        </span>
      </div>
    </div>
  );
}
