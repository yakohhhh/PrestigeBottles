"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import {
  ShoppingCart,
  TrendingUp,
  Eye,
  Search,
  CheckCircle,
  Clock,
  XCircle,
  Wine,
  RefreshCw,
  X,
  Minus,
  Plus,
  AlertCircle,
  BadgeCheck,
  Wallet,
  Heart,
  SlidersHorizontal,
  ArrowUpDown,
  Flame,
  Sparkles,
  Gem,
  Send,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { fetchBottles, Bottle } from "@/lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type WineCouleur = "Rouge" | "Blanc" | "Rosé" | "Effervescent";
type SortOption =
  | "recent"
  | "prix-asc"
  | "prix-desc"
  | "confiance"
  | "tendance";
type ListingBadge = "Nouveau" | "Rare" | "Premium";
type ListingStatus = "disponible" | "en_vente" | "vendue" | "en_attente";

interface MarketListing {
  id: string;
  nom: string;
  appellation: string;
  region: string;
  millesime: string;
  couleur: WineCouleur;
  prix: number;
  quantite: number;
  scoreConfiance: number;
  vendeur: string;
  vendeurVerifie: boolean;
  description?: string;
  tendance12m: number;
  badge?: ListingBadge;
  favoris: number;
  vues: number;
  dateAjout: string;
}

// ---------------------------------------------------------------------------
// Mock data — 18 listings
// ---------------------------------------------------------------------------

const mockListings: MarketListing[] = [
  {
    id: "ml-1",
    nom: "Château Pétrus",
    appellation: "Pomerol",
    region: "Bordeaux",
    millesime: "2018",
    couleur: "Rouge",
    prix: 3200,
    quantite: 2,
    scoreConfiance: 97,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 12.4,
    favoris: 24,
    vues: 312,
    dateAjout: "Il y a 2j",
    badge: "Premium",
  },
  {
    id: "ml-2",
    nom: "Château Margaux",
    appellation: "Margaux 1er GCC",
    region: "Bordeaux",
    millesime: "2015",
    couleur: "Rouge",
    prix: 890,
    quantite: 3,
    scoreConfiance: 96,
    vendeur: "Succession Dupont",
    vendeurVerifie: true,
    tendance12m: 15.1,
    favoris: 18,
    vues: 187,
    dateAjout: "Il y a 3j",
  },
  {
    id: "ml-3",
    nom: "Château Latour",
    appellation: "Pauillac 1er GCC",
    region: "Bordeaux",
    millesime: "2010",
    couleur: "Rouge",
    prix: 1200,
    quantite: 1,
    scoreConfiance: 98,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 18.5,
    favoris: 31,
    vues: 498,
    dateAjout: "Il y a 1j",
    badge: "Rare",
  },
  {
    id: "ml-4",
    nom: "Château Cheval Blanc",
    appellation: "Saint-Émilion GCC",
    region: "Bordeaux",
    millesime: "2016",
    couleur: "Rouge",
    prix: 680,
    quantite: 4,
    scoreConfiance: 95,
    vendeur: "Succession Renard",
    vendeurVerifie: true,
    tendance12m: 14.8,
    favoris: 11,
    vues: 142,
    dateAjout: "Il y a 5j",
    description: "Conservation parfaite en cave climatisée.",
  },
  {
    id: "ml-5",
    nom: "Château d'Yquem",
    appellation: "Sauternes 1er CC Sup.",
    region: "Bordeaux",
    millesime: "2015",
    couleur: "Blanc",
    prix: 520,
    quantite: 3,
    scoreConfiance: 96,
    vendeur: "Vins & Patrimoine",
    vendeurVerifie: true,
    tendance12m: 11.3,
    favoris: 9,
    vues: 95,
    dateAjout: "Il y a 6j",
    description: "Millésime exceptionnel, note Parker 99.",
  },
  {
    id: "ml-6",
    nom: "Romanée-Conti",
    appellation: "Vosne-Romanée Grand Cru",
    region: "Bourgogne",
    millesime: "2019",
    couleur: "Rouge",
    prix: 14500,
    quantite: 1,
    scoreConfiance: 99,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 18.2,
    favoris: 41,
    vues: 621,
    dateAjout: "Il y a 1j",
    badge: "Premium",
    description: "Provenance vérifiée, caisse bois d'origine.",
  },
  {
    id: "ml-7",
    nom: "Chambolle-Musigny",
    appellation: "1er Cru Les Amoureuses",
    region: "Bourgogne",
    millesime: "2020",
    couleur: "Rouge",
    prix: 340,
    quantite: 6,
    scoreConfiance: 88,
    vendeur: "Thomas Bernier",
    vendeurVerifie: false,
    tendance12m: 6.3,
    favoris: 4,
    vues: 58,
    dateAjout: "Il y a 4j",
    badge: "Nouveau",
  },
  {
    id: "ml-8",
    nom: "Montrachet Grand Cru",
    appellation: "Puligny-Montrachet GC",
    region: "Bourgogne",
    millesime: "2021",
    couleur: "Blanc",
    prix: 890,
    quantite: 2,
    scoreConfiance: 94,
    vendeur: "Estate Cellars",
    vendeurVerifie: true,
    tendance12m: 9.7,
    favoris: 15,
    vues: 203,
    dateAjout: "Il y a 2j",
  },
  {
    id: "ml-9",
    nom: "Gevrey-Chambertin",
    appellation: "1er Cru Les Cazetiers",
    region: "Bourgogne",
    millesime: "2018",
    couleur: "Rouge",
    prix: 420,
    quantite: 3,
    scoreConfiance: 90,
    vendeur: "Succession Martin",
    vendeurVerifie: false,
    tendance12m: 8.1,
    favoris: 6,
    vues: 74,
    dateAjout: "Il y a 1sem",
  },
  {
    id: "ml-10",
    nom: "Dom Pérignon",
    appellation: "Champagne",
    region: "Champagne",
    millesime: "2013",
    couleur: "Effervescent",
    prix: 185,
    quantite: 6,
    scoreConfiance: 92,
    vendeur: "Vins & Patrimoine",
    vendeurVerifie: true,
    tendance12m: 7.1,
    favoris: 8,
    vues: 112,
    dateAjout: "Il y a 3j",
  },
  {
    id: "ml-11",
    nom: "Krug Grande Cuvée",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "NV",
    couleur: "Effervescent",
    prix: 220,
    quantite: 3,
    scoreConfiance: 91,
    vendeur: "Jean-Pierre L.",
    vendeurVerifie: false,
    tendance12m: 5.8,
    favoris: 5,
    vues: 67,
    dateAjout: "Il y a 5j",
    badge: "Nouveau",
  },
  {
    id: "ml-12",
    nom: "Cristal Roederer",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "2014",
    couleur: "Effervescent",
    prix: 280,
    quantite: 4,
    scoreConfiance: 93,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 9.4,
    favoris: 12,
    vues: 156,
    dateAjout: "Il y a 4j",
  },
  {
    id: "ml-13",
    nom: "Hermitage La Chapelle",
    appellation: "Hermitage AC",
    region: "Rhone",
    millesime: "2017",
    couleur: "Rouge",
    prix: 450,
    quantite: 2,
    scoreConfiance: 89,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 6.7,
    favoris: 7,
    vues: 89,
    dateAjout: "Il y a 6j",
  },
  {
    id: "ml-14",
    nom: "Côte-Rôtie La Turque",
    appellation: "Côte-Rôtie AC",
    region: "Rhone",
    millesime: "2019",
    couleur: "Rouge",
    prix: 380,
    quantite: 3,
    scoreConfiance: 87,
    vendeur: "Thomas Bernier",
    vendeurVerifie: false,
    tendance12m: 5.2,
    favoris: 3,
    vues: 45,
    dateAjout: "Il y a 1sem",
  },
  {
    id: "ml-15",
    nom: "Opus One",
    appellation: "Napa Valley",
    region: "Autre",
    millesime: "2020",
    couleur: "Rouge",
    prix: 395,
    quantite: 3,
    scoreConfiance: 91,
    vendeur: "Estate Cellars",
    vendeurVerifie: false,
    tendance12m: 5.3,
    favoris: 6,
    vues: 78,
    dateAjout: "Il y a 3j",
  },
  {
    id: "ml-16",
    nom: "Sassicaia",
    appellation: "Bolgheri Sassicaia DOC",
    region: "Autre",
    millesime: "2019",
    couleur: "Rouge",
    prix: 270,
    quantite: 5,
    scoreConfiance: 88,
    vendeur: "Estate Cellars",
    vendeurVerifie: false,
    tendance12m: 4.2,
    favoris: 2,
    vues: 34,
    dateAjout: "Il y a 2sem",
    badge: "Nouveau",
  },
  {
    id: "ml-17",
    nom: "Penfolds Grange",
    appellation: "Barossa Valley SA",
    region: "Autre",
    millesime: "2016",
    couleur: "Rouge",
    prix: 650,
    quantite: 2,
    scoreConfiance: 90,
    vendeur: "Succession Dupont",
    vendeurVerifie: true,
    tendance12m: 10.1,
    favoris: 14,
    vues: 178,
    dateAjout: "Il y a 4j",
    badge: "Rare",
  },
  {
    id: "ml-18",
    nom: "Screaming Eagle",
    appellation: "Napa Valley Cabernet",
    region: "Autre",
    millesime: "2018",
    couleur: "Rouge",
    prix: 2800,
    quantite: 1,
    scoreConfiance: 95,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 16.3,
    favoris: 33,
    vues: 445,
    dateAjout: "Il y a 2j",
    badge: "Rare",
  },
];

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ALL_REGIONS = [
  "Bordeaux",
  "Bourgogne",
  "Champagne",
  "Rhone",
  "Autre",
] as const;

const ALL_COULEURS: WineCouleur[] = [
  "Rouge",
  "Blanc",
  "Rosé",
  "Effervescent",
];

const regionStyles: Record<string, string> = {
  Bordeaux: "bg-wine/10 text-wine border-wine/20",
  Bourgogne: "bg-gold/10 text-gold-muted border-gold/20",
  Champagne: "bg-olive/10 text-olive border-olive/20",
  Rhone: "bg-rose-50 text-rose-600 border-rose-200",
  Loire: "bg-blue-50 text-blue-600 border-blue-200",
  Alsace: "bg-purple-50 text-purple-600 border-purple-200",
  Languedoc: "bg-orange-50 text-orange-600 border-orange-200",
  Provence: "bg-pink-50 text-pink-600 border-pink-200",
  Autre: "bg-slate/10 text-slate border-slate/20",
};

const couleurConfig: Record<
  WineCouleur,
  { gradient: string; iconColor: string; dot: string }
> = {
  Rouge: {
    gradient: "from-[#722F37]/20 via-[#722F37]/10 to-[#722F37]/5",
    iconColor: "text-wine/60",
    dot: "bg-wine",
  },
  Blanc: {
    gradient: "from-[#B8963E]/20 via-[#B8963E]/10 to-[#B8963E]/5",
    iconColor: "text-gold/60",
    dot: "bg-gold",
  },
  Rosé: {
    gradient: "from-pink-200/40 via-pink-100/20 to-pink-50/10",
    iconColor: "text-pink-400/60",
    dot: "bg-pink-400",
  },
  Effervescent: {
    gradient: "from-[#6F7D4E]/15 via-[#6F7D4E]/8 to-surface-bg",
    iconColor: "text-olive/60",
    dot: "bg-olive",
  },
};

const badgeConfig: Record<
  ListingBadge,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  Nouveau: {
    label: "Nouveau",
    className: "bg-blue-600 text-white",
    Icon: Sparkles,
  },
  Rare: {
    label: "Rare",
    className: "bg-wine text-white",
    Icon: Gem,
  },
  Premium: {
    label: "Premium",
    className: "bg-gold text-white",
    Icon: Flame,
  },
};

const statusConfig: Record<
  ListingStatus,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  disponible: {
    label: "Disponible",
    className: "bg-green-50 text-green-700 border-green-200",
    Icon: CheckCircle,
  },
  en_vente: {
    label: "En vente",
    className: "bg-blue-50 text-blue-700 border-blue-200",
    Icon: ShoppingCart,
  },
  vendue: {
    label: "Vendue",
    className: "bg-slate/10 text-slate border-slate/20",
    Icon: XCircle,
  },
  en_attente: {
    label: "En attente",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    Icon: Clock,
  },
};

const sortOptions: { value: SortOption; label: string }[] = [
  { value: "recent", label: "Plus récents" },
  { value: "prix-asc", label: "Prix croissant" },
  { value: "prix-desc", label: "Prix décroissant" },
  { value: "confiance", label: "Mieux notés" },
  { value: "tendance", label: "Tendance" },
];

// ---------------------------------------------------------------------------
// Wine bottle visual placeholder
// ---------------------------------------------------------------------------

function BottleVisual({ couleur }: { couleur: WineCouleur }) {
  const cfg = couleurConfig[couleur];
  return (
    <div
      className={cn(
        "w-full h-44 bg-gradient-to-b flex flex-col items-center justify-center gap-2",
        cfg.gradient
      )}
    >
      <Wine className={cn("w-14 h-14", cfg.iconColor)} />
      <div className="flex items-center gap-1.5">
        <div className={cn("w-1.5 h-1.5 rounded-full", cfg.dot)} />
        <span className="text-[11px] font-medium text-slate/60 uppercase tracking-wider">
          {couleur}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Seller avatar
// ---------------------------------------------------------------------------

function SellerAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div
      className={cn(
        "rounded-full bg-wine/10 text-wine font-bold flex items-center justify-center shrink-0",
        size === "sm" ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-xs"
      )}
    >
      {initials}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Listing card (Vinted style)
// ---------------------------------------------------------------------------

interface ListingCardProps {
  listing: MarketListing;
  favorited: boolean;
  onToggleFavorite: (id: string) => void;
}

function ListingCard({ listing, favorited, onToggleFavorite }: ListingCardProps) {
  const badgeCfg = listing.badge ? badgeConfig[listing.badge] : null;

  return (
    <div className="bg-white rounded-2xl border border-surface-border overflow-hidden group hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col">
      {/* Visual area */}
      <div className="relative">
        <BottleVisual couleur={listing.couleur} />

        {/* Price */}
        <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm rounded-full px-3 py-1 shadow-sm border border-surface-border/50">
          <span className="text-sm font-bold text-wine font-mono">
            {listing.prix.toLocaleString("fr-FR")} €
          </span>
        </div>

        {/* Heart */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(listing.id);
          }}
          className={cn(
            "absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all",
            favorited
              ? "bg-wine text-white shadow-md"
              : "bg-white/90 text-slate hover:text-wine hover:bg-white shadow-sm"
          )}
        >
          <Heart className={cn("w-4 h-4", favorited && "fill-current")} />
        </button>

        {/* Badge */}
        {badgeCfg && (
          <div
            className={cn(
              "absolute top-2 left-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm",
              badgeCfg.className
            )}
          >
            <badgeCfg.Icon className="w-3 h-3" />
            {badgeCfg.label}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        {/* Name & appellation */}
        <div>
          <h3 className="font-bold text-charcoal text-sm leading-tight truncate">
            {listing.nom}
          </h3>
          <p className="text-xs text-slate mt-0.5 truncate">
            {listing.appellation} · {listing.millesime}
          </p>
        </div>

        {/* Region + qty */}
        <div className="flex items-center justify-between">
          <Badge
            variant="outline"
            className={cn(
              "text-[11px] font-medium",
              regionStyles[listing.region] ??
                "bg-slate/10 text-slate border-slate/20"
            )}
          >
            {listing.region}
          </Badge>
          <span className="text-[11px] text-slate">
            {listing.quantite} btl. dispo.
          </span>
        </div>

        {/* Score confiance */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-surface-bg rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full",
                listing.scoreConfiance >= 90
                  ? "bg-green-500"
                  : listing.scoreConfiance >= 80
                  ? "bg-gold"
                  : "bg-amber-500"
              )}
              style={{ width: `${listing.scoreConfiance}%` }}
            />
          </div>
          <span className="text-[11px] font-mono text-charcoal font-semibold w-12 shrink-0">
            {listing.scoreConfiance}/100
          </span>
        </div>

        {/* Tendance */}
        <div className="flex items-center gap-1.5 text-xs">
          <TrendingUp
            className={cn(
              "w-3.5 h-3.5",
              listing.tendance12m >= 10
                ? "text-green-600"
                : listing.tendance12m >= 5
                ? "text-green-500"
                : "text-amber-500"
            )}
          />
          <span
            className={cn(
              "font-mono font-semibold",
              listing.tendance12m >= 10
                ? "text-green-600"
                : listing.tendance12m >= 5
                ? "text-green-500"
                : "text-amber-500"
            )}
          >
            {listing.tendance12m >= 0 ? "+" : ""}
            {listing.tendance12m}% / 12 mois
          </span>
        </div>

        {/* Separator */}
        <div className="border-t border-surface-border" />

        {/* Seller */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <SellerAvatar name={listing.vendeur} />
            <span className="text-xs text-slate truncate">{listing.vendeur}</span>
            {listing.vendeurVerifie && (
              <BadgeCheck className="w-3.5 h-3.5 text-wine shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate shrink-0">
            <span className="flex items-center gap-0.5">
              <Eye className="w-3 h-3" />
              {listing.vues}
            </span>
            <span className="flex items-center gap-0.5">
              <Heart className="w-3 h-3" />
              {listing.favoris}
            </span>
          </div>
        </div>

        {/* Date */}
        <p className="text-[11px] text-slate/70">{listing.dateAjout}</p>

        {/* Description */}
        {listing.description && (
          <p className="text-[11px] text-slate bg-surface-bg rounded-lg px-2.5 py-2 leading-relaxed line-clamp-2">
            {listing.description}
          </p>
        )}

        {/* CTA */}
        <div className="flex items-center gap-2 mt-auto pt-1">
          <Link
            href="/dashboard/checkout"
            className="flex h-8 flex-1 items-center justify-center rounded-full bg-wine text-xs text-white hover:bg-wine-hover"
          >
            <ShoppingCart className="w-3.5 h-3.5 mr-1.5" />
            Passer au checkout
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="border-surface-border text-slate hover:text-wine hover:border-wine/30 h-8 w-8 p-0 rounded-full"
          >
            <Send className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// My listing card (Mes annonces tab)
// ---------------------------------------------------------------------------

interface MyListingCardProps {
  bottle: Bottle;
  isListed: boolean;
  onSell: () => void;
  onRetire: () => void;
}

function MyListingCard({ bottle, isListed, onSell, onRetire }: MyListingCardProps) {
  const couleur: WineCouleur = "Rouge";
  const status: ListingStatus = isListed ? "en_vente" : "disponible";
  const statusCfg = statusConfig[status];
  const commission = bottle.valeurUnitaire * 0.05;
  const net = bottle.valeurUnitaire - commission;

  return (
    <div className="bg-white rounded-2xl border border-surface-border overflow-hidden hover:shadow-md transition-shadow flex flex-col">
      {/* Visual */}
      <div className="relative">
        <BottleVisual couleur={couleur} />
        <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm rounded-full px-3 py-1 shadow-sm border border-surface-border/50">
          <span className="text-sm font-bold text-wine font-mono">
            {bottle.valeurUnitaire.toLocaleString("fr-FR")} €
          </span>
        </div>
        <div className="absolute top-2 right-2">
          <Badge
            className={cn("text-[11px] gap-1 border", statusCfg.className)}
          >
            <statusCfg.Icon className="w-3 h-3" />
            {statusCfg.label}
          </Badge>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-bold text-charcoal text-sm truncate">{bottle.nom}</h3>
          <p className="text-xs text-slate mt-0.5 truncate">
            {bottle.appellation} · {bottle.millesime}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs">
          <Badge
            variant="outline"
            className={cn(
              "text-[11px]",
              regionStyles[bottle.region] ??
                "bg-slate/10 text-slate border-slate/20"
            )}
          >
            {bottle.region}
          </Badge>
          <span className="text-slate">
            {bottle.quantite} en stock
          </span>
        </div>

        <div className="bg-surface-bg rounded-xl p-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate">Valeur marchande</span>
            <span className="font-mono font-semibold text-charcoal">
              {bottle.valeurUnitaire.toLocaleString("fr-FR")} €
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate">Commission (5%)</span>
            <span className="font-mono text-slate">
              − {commission.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €
            </span>
          </div>
          <div className="flex justify-between border-t border-surface-border pt-1.5">
            <span className="text-charcoal font-medium">Revenu net</span>
            <span className="font-mono font-bold text-green-700">
              {net.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-auto">
          {!isListed ? (
            <Button
              size="sm"
              className="flex-1 bg-wine hover:bg-wine-hover text-white text-xs rounded-full h-8"
              onClick={onSell}
            >
              <ShoppingCart className="w-3.5 h-3.5 mr-1.5" />
              Mettre en vente
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 border-surface-border text-charcoal hover:border-wine/30 text-xs rounded-full h-8"
              >
                <Pencil className="w-3 h-3 mr-1.5" />
                Modifier
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-surface-border text-slate hover:text-red-600 hover:border-red-200 text-xs rounded-full h-8 px-3"
                onClick={onRetire}
              >
                Retirer
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sell modal
// ---------------------------------------------------------------------------

interface SellModalProps {
  bottle: Bottle;
  onClose: () => void;
  onConfirm: (bottleId: string) => void;
}

function SellBottleModal({ bottle, onClose, onConfirm }: SellModalProps) {
  const [price, setPrice] = useState(bottle.valeurUnitaire);
  const [qty, setQty] = useState(1);
  const commission = price * 0.05;
  const net = price - commission;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl border border-surface-border shadow-2xl w-full max-w-md mx-4">
        <div className="flex items-start justify-between p-6 border-b border-surface-border">
          <div>
            <h3 className="text-lg font-bold text-charcoal">
              Publier une annonce
            </h3>
            <p className="text-sm text-slate mt-0.5">
              {bottle.nom} · {bottle.millesime}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-bg text-slate transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Prix */}
          <div>
            <label className="block text-xs font-medium text-slate uppercase tracking-wider mb-2">
              Prix de vente
            </label>
            <div className="relative">
              <Input
                type="number"
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="border-surface-border pr-14"
                min={1}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate font-mono">
                EUR
              </span>
            </div>
            <p className="text-[11px] text-slate mt-1.5 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-gold" />
              Prix conseillé :{" "}
              <span className="font-mono font-semibold text-charcoal ml-1">
                {bottle.valeurUnitaire.toLocaleString("fr-FR")} €
              </span>
            </p>
          </div>

          {/* Quantité */}
          <div>
            <label className="block text-xs font-medium text-slate uppercase tracking-wider mb-2">
              Quantité
            </label>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="w-8 h-8 rounded-lg border border-surface-border flex items-center justify-center text-slate hover:text-charcoal hover:border-wine/30 transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-lg font-bold text-charcoal font-mono w-8 text-center">
                {qty}
              </span>
              <button
                onClick={() => setQty(Math.min(bottle.quantite, qty + 1))}
                className="w-8 h-8 rounded-lg border border-surface-border flex items-center justify-center text-slate hover:text-charcoal hover:border-wine/30 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs text-slate">
                / {bottle.quantite} disponible
                {bottle.quantite > 1 ? "s" : ""}
              </span>
            </div>
          </div>

          {/* Récap finances */}
          <div className="bg-surface-bg rounded-xl border border-surface-border p-4 space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate">Prix unitaire</span>
              <span className="font-mono font-medium text-charcoal">
                {price.toLocaleString("fr-FR")} €
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate">Commission (5%)</span>
              <span className="font-mono text-slate">
                −{" "}
                {commission.toLocaleString("fr-FR", {
                  maximumFractionDigits: 2,
                })}{" "}
                €
              </span>
            </div>
            <div className="flex items-center justify-between text-sm border-t border-surface-border pt-2.5">
              <span className="font-semibold text-charcoal">
                Revenu net / btl.
              </span>
              <span className="font-mono font-bold text-green-700">
                {net.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €
              </span>
            </div>
            {qty > 1 && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-charcoal">
                  Total net ({qty} btl.)
                </span>
                <span className="font-mono font-bold text-green-700">
                  {(net * qty).toLocaleString("fr-FR", {
                    maximumFractionDigits: 2,
                  })}{" "}
                  €
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 px-6 pb-6">
          <Button
            variant="outline"
            className="flex-1 border-surface-border text-slate"
            onClick={onClose}
          >
            Annuler
          </Button>
          <Button
            className="flex-1 bg-wine hover:bg-wine-hover text-white rounded-full"
            onClick={() => onConfirm(bottle.id)}
          >
            <ShoppingCart className="w-4 h-4 mr-2" />
            Publier
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Filter sidebar (Explorer)
// ---------------------------------------------------------------------------

interface FilterState {
  priceMin: number | "";
  priceMax: number | "";
  regions: Set<string>;
  couleurs: Set<WineCouleur>;
  scoreMin: number;
  verifiedOnly: boolean;
}

interface FilterSidebarProps {
  filters: FilterState;
  onChange: (f: FilterState) => void;
  sort: SortOption;
  onSortChange: (s: SortOption) => void;
}

function FilterSidebar({
  filters,
  onChange,
  sort,
  onSortChange,
}: FilterSidebarProps) {
  function toggleRegion(r: string) {
    const next = new Set(filters.regions);
    if (next.has(r)) next.delete(r);
    else next.add(r);
    onChange({ ...filters, regions: next });
  }

  function toggleCouleur(c: WineCouleur) {
    const next = new Set(filters.couleurs);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    onChange({ ...filters, couleurs: next });
  }

  const hasActiveFilters =
    filters.priceMin !== "" ||
    filters.priceMax !== "" ||
    filters.regions.size > 0 ||
    filters.couleurs.size > 0 ||
    filters.scoreMin > 0 ||
    filters.verifiedOnly;

  function reset() {
    onChange({
      priceMin: "",
      priceMax: "",
      regions: new Set(),
      couleurs: new Set(),
      scoreMin: 0,
      verifiedOnly: false,
    });
  }

  return (
    <aside className="w-52 shrink-0 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filtres
        </h3>
        {hasActiveFilters && (
          <button
            onClick={reset}
            className="text-[11px] text-wine hover:text-wine-hover underline underline-offset-2"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {/* Sort */}
      <div>
        <p className="text-[11px] font-semibold text-slate uppercase tracking-wider mb-2 flex items-center gap-1">
          <ArrowUpDown className="w-3 h-3" />
          Trier par
        </p>
        <div className="space-y-0.5">
          {sortOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => onSortChange(opt.value)}
              className={cn(
                "w-full text-left text-sm px-2.5 py-1.5 rounded-lg transition-colors",
                sort === opt.value
                  ? "bg-wine/5 text-wine font-semibold"
                  : "text-slate hover:text-charcoal hover:bg-surface-bg"
              )}
            >
              {sort === opt.value && (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-wine mr-2 align-middle" />
              )}
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-surface-border" />

      {/* Prix */}
      <div>
        <p className="text-[11px] font-semibold text-slate uppercase tracking-wider mb-2">
          Prix (€)
        </p>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            placeholder="Min"
            value={filters.priceMin}
            onChange={(e) =>
              onChange({
                ...filters,
                priceMin: e.target.value ? Number(e.target.value) : "",
              })
            }
            className="border-surface-border text-sm h-8 px-2"
            min={0}
          />
          <span className="text-slate text-xs">–</span>
          <Input
            type="number"
            placeholder="Max"
            value={filters.priceMax}
            onChange={(e) =>
              onChange({
                ...filters,
                priceMax: e.target.value ? Number(e.target.value) : "",
              })
            }
            className="border-surface-border text-sm h-8 px-2"
            min={0}
          />
        </div>
      </div>

      <div className="border-t border-surface-border" />

      {/* Couleur */}
      <div>
        <p className="text-[11px] font-semibold text-slate uppercase tracking-wider mb-2">
          Couleur
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ALL_COULEURS.map((c) => {
            const cfg = couleurConfig[c];
            const active = filters.couleurs.has(c);
            return (
              <button
                key={c}
                onClick={() => toggleCouleur(c)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all",
                  active
                    ? "bg-charcoal text-white border-charcoal"
                    : "bg-white text-slate border-surface-border hover:border-charcoal/30"
                )}
              >
                <div className={cn("w-2 h-2 rounded-full", cfg.dot)} />
                {c}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-surface-border" />

      {/* Région */}
      <div>
        <p className="text-[11px] font-semibold text-slate uppercase tracking-wider mb-2">
          Région
        </p>
        <div className="space-y-1">
          {ALL_REGIONS.map((r) => {
            const active = filters.regions.has(r);
            const count = mockListings.filter((l) => l.region === r).length;
            return (
              <button
                key={r}
                onClick={() => toggleRegion(r)}
                className={cn(
                  "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm transition-colors",
                  active
                    ? "bg-wine/5 text-wine font-semibold"
                    : "text-slate hover:text-charcoal hover:bg-surface-bg"
                )}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                      active
                        ? "bg-wine border-wine"
                        : "border-surface-border bg-white"
                    )}
                  >
                    {active && (
                      <svg
                        className="w-2.5 h-2.5 text-white"
                        fill="none"
                        viewBox="0 0 12 12"
                      >
                        <path
                          d="M2 6l3 3 5-5"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </div>
                  {r}
                </div>
                <span className="text-[11px] font-mono text-slate/60">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-surface-border" />

      {/* Score */}
      <div>
        <p className="text-[11px] font-semibold text-slate uppercase tracking-wider mb-2">
          Score de confiance
        </p>
        <div className="space-y-0.5">
          {[
            { label: "Tous les scores", value: 0 },
            { label: "80 et plus", value: 80 },
            { label: "85 et plus", value: 85 },
            { label: "90 et plus", value: 90 },
            { label: "95 et plus", value: 95 },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => onChange({ ...filters, scoreMin: opt.value })}
              className={cn(
                "w-full text-left text-sm px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-2",
                filters.scoreMin === opt.value
                  ? "bg-wine/5 text-wine font-semibold"
                  : "text-slate hover:text-charcoal hover:bg-surface-bg"
              )}
            >
              {filters.scoreMin === opt.value && (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-wine shrink-0" />
              )}
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-surface-border" />

      {/* Vendeurs vérifiés */}
      <div>
        <button
          onClick={() =>
            onChange({ ...filters, verifiedOnly: !filters.verifiedOnly })
          }
          className={cn(
            "w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition-all",
            filters.verifiedOnly
              ? "bg-wine/5 border-wine/20 text-wine"
              : "bg-white border-surface-border text-slate hover:border-wine/20"
          )}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <BadgeCheck className="w-4 h-4" />
            Vendeurs vérifiés
          </div>
          <div
            className={cn(
              "w-9 h-5 rounded-full transition-all relative",
              filters.verifiedOnly ? "bg-wine" : "bg-surface-border"
            )}
          >
            <div
              className={cn(
                "absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform",
                filters.verifiedOnly ? "translate-x-4" : "translate-x-0.5"
              )}
            />
          </div>
        </button>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

type TabId = "mes-annonces" | "explorer";

export default function MarketplacePage() {
  const [activeTab, setActiveTab] = useState<TabId>("mes-annonces");
  const [bottles, setBottles] = useState<Bottle[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [listedIds, setListedIds] = useState<Set<string>>(new Set());
  const [sellModal, setSellModal] = useState<Bottle | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  // Explorer state
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("Tous");
  const [sort, setSort] = useState<SortOption>("recent");
  const [filters, setFilters] = useState<FilterState>({
    priceMin: "",
    priceMax: "",
    regions: new Set(),
    couleurs: new Set(),
    scoreMin: 0,
    verifiedOnly: false,
  });

  const loadBottles = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const data = await fetchBottles();
      setBottles(data);
    } catch {
      setApiError(
        "Impossible de charger les bouteilles. Reconnectez-vous, puis réessayez ; en développement local, vérifiez que le backend est démarré (npm run dev)."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBottles();
  }, [loadBottles]);

  const handleConfirmSell = useCallback((bottleId: string) => {
    setListedIds((prev) => new Set([...prev, bottleId]));
    setSellModal(null);
  }, []);

  const handleRetire = useCallback((bottleId: string) => {
    setListedIds((prev) => {
      const next = new Set(prev);
      next.delete(bottleId);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Derived stats
  const totalEnVente = listedIds.size;
  const revenusEstimes = Array.from(listedIds).reduce((acc, id) => {
    const b = bottles.find((b) => b.id === id);
    return acc + (b ? b.valeurUnitaire * 0.95 : 0);
  }, 0);

  // Filtered + sorted listings
  const filteredListings = useMemo(() => {
    let result = [...mockListings];

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (l) =>
          l.nom.toLowerCase().includes(q) ||
          l.appellation.toLowerCase().includes(q) ||
          l.vendeur.toLowerCase().includes(q)
      );
    }

    // Category chip
    if (activeCategory !== "Tous") {
      result = result.filter((l) => l.region === activeCategory);
    }

    // Region checkboxes
    if (filters.regions.size > 0) {
      result = result.filter((l) => filters.regions.has(l.region));
    }

    // Couleur
    if (filters.couleurs.size > 0) {
      result = result.filter((l) => filters.couleurs.has(l.couleur));
    }

    // Prix
    if (filters.priceMin !== "") {
      result = result.filter((l) => l.prix >= (filters.priceMin as number));
    }
    if (filters.priceMax !== "") {
      result = result.filter((l) => l.prix <= (filters.priceMax as number));
    }

    // Score
    if (filters.scoreMin > 0) {
      result = result.filter((l) => l.scoreConfiance >= filters.scoreMin);
    }

    // Verified
    if (filters.verifiedOnly) {
      result = result.filter((l) => l.vendeurVerifie);
    }

    // Sort
    switch (sort) {
      case "prix-asc":
        result.sort((a, b) => a.prix - b.prix);
        break;
      case "prix-desc":
        result.sort((a, b) => b.prix - a.prix);
        break;
      case "confiance":
        result.sort((a, b) => b.scoreConfiance - a.scoreConfiance);
        break;
      case "tendance":
        result.sort((a, b) => b.tendance12m - a.tendance12m);
        break;
      default:
        break;
    }

    return result;
  }, [search, activeCategory, filters, sort]);

  const categories = ["Tous", ...Array.from(new Set(mockListings.map((l) => l.region)))];

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "mes-annonces", label: "Mes annonces", count: totalEnVente },
    {
      id: "explorer",
      label: "Explorer",
      count: filteredListings.length,
    },
  ];

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* ----------------------------------------------------------------- */}
      {/* Page header                                                        */}
      {/* ----------------------------------------------------------------- */}
      <header className="bg-white border-b border-surface-border px-6 py-5">
        <div className="max-w-7xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-charcoal">Marketplace</h1>
            <p className="text-sm text-slate mt-1">
              Vendez vos bouteilles ou acquérez des références premium auprès de
              particuliers vérifiés
            </p>
          </div>
        </div>
      </header>

      {/* ----------------------------------------------------------------- */}
      {/* Main                                                               */}
      {/* ----------------------------------------------------------------- */}
      <main className="flex-1 overflow-y-auto bg-surface-bg">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          {/* API error */}
          {apiError && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700 font-medium flex-1">{apiError}</p>
              <button
                onClick={loadBottles}
                className="p-1 rounded-lg hover:bg-red-100 text-red-500 transition-colors shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-white rounded-xl border border-surface-border p-1 w-fit">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all",
                  activeTab === tab.id
                    ? "bg-wine text-white shadow-sm"
                    : "text-slate hover:text-charcoal hover:bg-surface-bg"
                )}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      "text-[11px] font-mono px-1.5 py-0.5 rounded-full",
                      activeTab === tab.id
                        ? "bg-white/20 text-white"
                        : "bg-surface-bg text-slate"
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* ============================================================= */}
          {/* MES ANNONCES                                                   */}
          {/* ============================================================= */}
          {activeTab === "mes-annonces" && (
            <div className="space-y-6">
              {/* Stats */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: "Bouteilles éligibles",
                    value: loading ? "..." : String(bottles.length),
                    Icon: Wine,
                    iconBg: "bg-wine/5",
                    iconColor: "text-wine",
                  },
                  {
                    label: "En vente actuellement",
                    value: String(totalEnVente),
                    Icon: ShoppingCart,
                    iconBg: "bg-blue-50",
                    iconColor: "text-blue-600",
                  },
                  {
                    label: "Vendues ce mois",
                    value: "1",
                    Icon: CheckCircle,
                    iconBg: "bg-green-50",
                    iconColor: "text-green-600",
                  },
                  {
                    label: "Revenus nets estimés",
                    value:
                      revenusEstimes > 0
                        ? `${revenusEstimes.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`
                        : "— €",
                    Icon: Wallet,
                    iconBg: "bg-gold/5",
                    iconColor: "text-gold",
                  },
                ].map((s) => (
                  <Card
                    key={s.label}
                    className="p-4 border-surface-border bg-white flex items-center gap-3"
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                        s.iconBg
                      )}
                    >
                      <s.Icon className={cn("w-5 h-5", s.iconColor)} />
                    </div>
                    <div>
                      <p className="text-[11px] text-slate leading-tight">
                        {s.label}
                      </p>
                      <p className="text-xl font-bold text-charcoal font-mono mt-0.5">
                        {s.value}
                      </p>
                    </div>
                  </Card>
                ))}
              </div>

              {/* Section title */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-charcoal">
                    Vos bouteilles
                  </h2>
                  <p className="text-xs text-slate mt-0.5">
                    {loading
                      ? "Chargement..."
                      : `${bottles.length} référence${bottles.length !== 1 ? "s" : ""} dans votre cave`}
                  </p>
                </div>
              </div>

              {/* Grid */}
              {loading ? (
                <div className="text-center py-20">
                  <RefreshCw className="w-6 h-6 mx-auto mb-3 text-surface-border animate-spin" />
                  <p className="text-sm text-slate">Chargement de votre cave...</p>
                </div>
              ) : bottles.length === 0 ? (
                <div className="text-center py-20">
                  <Wine className="w-10 h-10 mx-auto mb-4 text-surface-border" />
                  <p className="text-sm text-slate">
                    Votre cave est vide. Ajoutez des bouteilles depuis
                    &quot;Ma cave&quot;.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {bottles.map((bottle) => (
                    <MyListingCard
                      key={bottle.id}
                      bottle={bottle}
                      isListed={listedIds.has(bottle.id)}
                      onSell={() => setSellModal(bottle)}
                      onRetire={() => handleRetire(bottle.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* EXPLORER                                                       */}
          {/* ============================================================= */}
          {activeTab === "explorer" && (
            <div className="space-y-5">
              {/* Stats strip */}
              <div className="flex items-center gap-6 px-4 py-3 bg-white rounded-xl border border-surface-border text-xs text-slate">
                <span>
                  <span className="font-bold text-charcoal font-mono">
                    {mockListings.length}
                  </span>{" "}
                  vins en vente
                </span>
                <div className="w-px h-4 bg-surface-border" />
                <span>
                  <span className="font-bold text-charcoal font-mono">
                    {new Set(mockListings.map((l) => l.vendeur)).size}
                  </span>{" "}
                  vendeurs actifs
                </span>
                <div className="w-px h-4 bg-surface-border hidden sm:block" />
                <span className="hidden sm:inline">
                  <span className="font-bold text-charcoal font-mono">47</span>{" "}
                  transactions ce mois
                </span>
                <div className="ml-auto flex items-center gap-1.5 text-wine">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span className="font-medium">
                    Vendeurs certifiés PrestigeBottles
                  </span>
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                <input
                  type="text"
                  placeholder="Rechercher un vin, une appellation, un vendeur..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-11 pl-11 pr-4 bg-white border border-surface-border rounded-xl text-sm text-charcoal placeholder:text-slate focus:outline-none focus:ring-2 focus:ring-wine/20 focus:border-wine/30 transition-all"
                />
              </div>

              {/* Category chips */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      "px-4 py-1.5 text-xs font-medium rounded-full border shrink-0 transition-all",
                      activeCategory === cat
                        ? "bg-charcoal text-white border-charcoal"
                        : "bg-white text-slate border-surface-border hover:border-charcoal/30 hover:text-charcoal"
                    )}
                  >
                    {cat}
                  </button>
                ))}
                <div className="ml-auto shrink-0 flex items-center gap-1.5 text-xs text-slate">
                  <span className="font-mono font-semibold text-charcoal">
                    {filteredListings.length}
                  </span>
                  résultat{filteredListings.length !== 1 ? "s" : ""}
                  {favorites.size > 0 && (
                    <span className="flex items-center gap-1 ml-2 text-wine">
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      {favorites.size} favori{favorites.size > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>

              {/* Layout: sidebar + grid */}
              <div className="flex gap-6 items-start">
                {/* Filter sidebar (desktop) */}
                <div className="hidden lg:block sticky top-4">
                  <FilterSidebar
                    filters={filters}
                    onChange={setFilters}
                    sort={sort}
                    onSortChange={setSort}
                  />
                </div>

                {/* Grid */}
                <div className="flex-1 min-w-0">
                  {filteredListings.length === 0 ? (
                    <div className="text-center py-24 bg-white rounded-2xl border border-surface-border">
                      <Wine className="w-10 h-10 mx-auto mb-4 text-surface-border" />
                      <p className="text-sm text-slate font-medium">
                        Aucune annonce ne correspond à vos critères.
                      </p>
                      <button
                        onClick={() => {
                          setSearch("");
                          setActiveCategory("Tous");
                          setFilters({
                            priceMin: "",
                            priceMax: "",
                            regions: new Set(),
                            couleurs: new Set(),
                            scoreMin: 0,
                            verifiedOnly: false,
                          });
                        }}
                        className="mt-3 text-xs text-wine hover:text-wine-hover underline underline-offset-2"
                      >
                        Réinitialiser tous les filtres
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                      {filteredListings.map((listing) => (
                        <ListingCard
                          key={listing.id}
                          listing={listing}
                          favorited={favorites.has(listing.id)}
                          onToggleFavorite={toggleFavorite}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <AlcoholLegalNotice />
        </div>
      </main>

      {/* Sell modal */}
      {sellModal && (
        <SellBottleModal
          bottle={sellModal}
          onClose={() => setSellModal(null)}
          onConfirm={handleConfirmSell}
        />
      )}
    </div>
  );
}
