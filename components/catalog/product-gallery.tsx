"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { canOptimizeImage, type ProductImage } from "@/lib/catalog/products";
import { BottlePlaceholder } from "@/components/catalog/product-card";

/**
 * Galerie de la fiche produit (#28).
 *
 * Deux niveaux de zoom, pour couvrir souris et tactile :
 * - survol souris : loupe x2 suivant le curseur, sans quitter la page ;
 * - clic / Entrée : ouverture plein écran, seule voie praticable au doigt.
 *
 * Les vignettes sont de vrais boutons, et les flèches gauche/droite font
 * défiler les vues au clavier.
 */

/** Cadrage de l'image principale : pleine largeur en mobile, une colonne
 *  sur deux à partir de `md`, plafonnée par le conteneur `max-w-6xl`. */
const MAIN_SIZES = "(max-width: 767px) 100vw, (max-width: 1152px) 45vw, 544px";

export function ProductGallery({
  images,
  productName,
}: {
  images: ProductImage[];
  productName: string;
}) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);

  if (images.length === 0) {
    return (
      <div
        role="img"
        aria-label={`${productName} — photo non disponible`}
        className="aspect-square w-full overflow-hidden rounded-2xl border border-surface-border bg-surface-card"
      >
        <BottlePlaceholder label="Photo à venir" />
      </div>
    );
  }

  const total = images.length;
  const active = images[index];

  const go = (next: number) => {
    setIndex((next + total) % total);
    setZoom(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(index + 1);
    }
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setZoom({
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100,
    });
  };

  return (
    <div onKeyDown={handleKeyDown}>
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setZoom(null)}
        aria-label={`Agrandir l'image : ${active.alt}`}
        className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-2xl border border-surface-border bg-surface-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
      >
        <Image
          src={active.src}
          alt={active.alt}
          fill
          sizes={MAIN_SIZES}
          unoptimized={!canOptimizeImage(active.src)}
          loading={index === 0 ? "eager" : "lazy"}
          fetchPriority={index === 0 ? "high" : "auto"}
          className="object-cover transition-transform duration-200 ease-out"
          style={
            zoom
              ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` }
              : undefined
          }
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-charcoal/75 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ZoomIn className="h-3.5 w-3.5" />
          Agrandir
        </span>
      </button>

      {total > 1 && (
        <ul className="mt-3 grid grid-cols-4 gap-3">
          {images.map((image, position) => (
            <li key={`${image.src}-${position}`}>
              <button
                type="button"
                onClick={() => go(position)}
                aria-label={`Vue ${position + 1} sur ${total} : ${image.alt}`}
                aria-current={position === index ? "true" : undefined}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-xl border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                  position === index
                    ? "border-wine"
                    : "border-surface-border hover:border-wine/40",
                )}
              >
                {/* alt vide : le bouton porte déjà le libellé, éviter la double annonce. */}
                <Image
                  src={image.src}
                  alt=""
                  fill
                  sizes="140px"
                  unoptimized={!canOptimizeImage(image.src)}
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        {/* Carré borné par le plus petit côté de la fenêtre : sinon, en paysage,
            l'image déborde et emporte hors écran le bouton de fermeture.
            `[&>button]` restyle ce bouton (fourni par DialogContent) comme les
            flèches, pour qu'il reste lisible sur le fond sombre. */}
        <DialogContent
          aria-describedby={undefined}
          className="w-[min(calc(100vw-2rem),calc(100dvh-2rem),64rem)] max-w-none border-0 bg-transparent p-0 shadow-none [&>button]:right-3 [&>button]:top-3 [&>button]:rounded-full [&>button]:bg-white/90 [&>button]:p-2.5 [&>button]:text-charcoal [&>button]:opacity-100 [&>button]:shadow [&>button]:hover:bg-white"
        >
          <DialogTitle className="sr-only">
            {productName} — vue {index + 1} sur {total}
          </DialogTitle>

          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-charcoal">
            <Image
              src={active.src}
              alt={active.alt}
              fill
              sizes="100vw"
              unoptimized={!canOptimizeImage(active.src)}
              className="object-contain"
            />

            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  aria-label="Vue précédente"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-charcoal shadow transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  aria-label="Vue suivante"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-charcoal shadow transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
