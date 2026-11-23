"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Minus, Plus, ShoppingCart, TrendingUp, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createListing,
  MIN_PRICE_EUR,
  updateListing,
  type Bottle,
  type BottleFormat,
  type Listing,
  type Region,
  type WineTypeCode,
} from "@/lib/api";
import { formatEur, regionLabel, WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { COUNTRY_LABELS, REGION_COUNTRIES, regionsOfCountry } from "@/backend/src/shared/regions";
import { ModalShell } from "./modal-shell";
import {
  ALL_WINE_TYPES,
  COMMISSION_RATE,
  deriveWineType,
  errorText,
  FORMAT_OPTIONS,
  FORMAT_SHORT_LABELS,
  isValidVintage,
  normalizeVintage,
} from "./config";

const MAX_LISTING_QUANTITY = 1000;

export type ListingFormTarget =
  | { mode: "create"; bottle: Bottle }
  | { mode: "edit"; listing: Listing; /** Stock de la bouteille liée, quand elle est dans la cave. */ maxQuantity?: number };

const labelClass = "block text-xs font-medium text-slate uppercase tracking-wider mb-2";
const selectClass =
  "w-full h-9 rounded-md border border-surface-border bg-white px-3 text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-wine/20 focus:border-wine/30";
const errorClass = "text-[11px] text-red-600 mt-1.5";

function initialPrice(target: ListingFormTarget): string {
  if (target.mode === "edit") return String(target.listing.priceEur);
  const value = target.bottle.valeurUnitaire;
  return String(Math.max(Number.isFinite(value) ? Math.round(value) : 0, MIN_PRICE_EUR));
}

/** Publication d'une bouteille de la cave, ou modification d'une annonce existante. */
export function ListingFormModal({
  target,
  onClose,
}: {
  target: ListingFormTarget;
  onClose: () => void;
}) {
  const ids = useId();
  const isCreate = target.mode === "create";
  const bottle = isCreate ? target.bottle : null;
  const listing = isCreate ? null : target.listing;
  const derivedType = bottle ? deriveWineType(bottle) : null;

  const [title, setTitle] = useState(bottle ? bottle.nom : listing!.title);
  const [vintage, setVintage] = useState(bottle ? normalizeVintage(bottle.millesime) : listing!.vintage);
  const [region, setRegion] = useState<Region>(bottle ? bottle.region : listing!.region);
  const [wineType, setWineType] = useState<WineTypeCode | "">(bottle ? (derivedType ?? "") : listing!.wineType);
  const [format, setFormat] = useState<BottleFormat>(listing ? listing.format : "bouteille");
  const [priceInput, setPriceInput] = useState(() => initialPrice(target));
  const [quantity, setQuantity] = useState(listing ? listing.quantity : 1);
  const [description, setDescription] = useState(listing ? listing.description : "");
  const [submitting, setSubmitting] = useState(false);

  const maxQuantity = bottle
    ? Math.max(1, bottle.quantite)
    : Math.max(listing!.quantity, (target.mode === "edit" && target.maxQuantity) || MAX_LISTING_QUANTITY);

  const price = priceInput.trim() === "" ? NaN : Number(priceInput);
  const priceError = !Number.isFinite(price)
    ? "Indiquez un prix de vente."
    : price < MIN_PRICE_EUR
      ? `Le prix minimum est de ${MIN_PRICE_EUR} €`
      : null;
  const titleError = isCreate && !title.trim() ? "Indiquez le nom du vin." : null;
  const vintageError =
    isCreate && !isValidVintage(vintage) ? "Millésime : une année à 4 chiffres, ou « NV » pour un vin sans millésime." : null;
  const wineTypeError = isCreate && !wineType ? "Choisissez la nature du vin." : null;
  const quantityValid = Number.isInteger(quantity) && quantity >= 1 && quantity <= maxQuantity;
  const invalid = Boolean(priceError || titleError || vintageError || wineTypeError || !quantityValid);

  const unitPrice = Number.isFinite(price) ? price : 0;
  const commission = unitPrice * COMMISSION_RATE;
  const net = unitPrice - commission;
  const suggestedPrice = bottle?.valeurUnitaire;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid || submitting) return;
    setSubmitting(true);
    const priceEur = Math.round(price * 100) / 100;
    try {
      if (bottle) {
        await createListing({
          cellarBottleId: bottle.id,
          wineVintageId: bottle.wineVintageId ?? undefined,
          title: title.trim(),
          vintage,
          region,
          wineType: wineType as WineTypeCode,
          format,
          priceEur,
          quantity,
          description: description.trim(),
          status: "active",
        });
        toast.success("Annonce publiée", { description: `${title.trim()} est maintenant en vente.` });
      } else {
        await updateListing(listing!.id, { priceEur, quantity, description: description.trim() });
        toast.success("Annonce mise à jour");
      }
      onClose();
    } catch (error) {
      toast.error(bottle ? "Publication impossible" : "Modification impossible", {
        description: errorText(error, "Le service ne répond pas. Réessayez dans un instant."),
      });
      setSubmitting(false);
    }
  }

  const titleId = `${ids}-title`;
  const field = (name: string) => `${ids}-${name}`;

  return (
    <ModalShell
      titleId={titleId}
      title={isCreate ? "Publier une annonce" : "Modifier l'annonce"}
      subtitle={
        isCreate
          ? `${bottle!.nom} · ${bottle!.millesime}`
          : `${listing!.title} · ${listing!.vintage} · ${FORMAT_SHORT_LABELS[listing!.format]}`
      }
      onClose={onClose}
      busy={submitting}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="p-6 space-y-5">
          {isCreate && (
            <>
              <div>
                <label htmlFor={field("name")} className={labelClass}>
                  Nom du vin
                </label>
                <Input
                  id={field("name")}
                  data-autofocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  aria-invalid={Boolean(titleError)}
                  aria-describedby={titleError ? field("name-error") : undefined}
                  className="border-surface-border"
                />
                {titleError && (
                  <p id={field("name-error")} className={errorClass}>
                    {titleError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={field("vintage")} className={labelClass}>
                    Millésime
                  </label>
                  <Input
                    id={field("vintage")}
                    value={vintage}
                    onChange={(e) => setVintage(e.target.value.trim().toUpperCase())}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="2015 ou NV"
                    aria-invalid={Boolean(vintageError)}
                    aria-describedby={vintageError ? field("vintage-error") : undefined}
                    className="border-surface-border font-mono"
                  />
                </div>
                <div>
                  <label htmlFor={field("region")} className={labelClass}>
                    Région
                  </label>
                  <select
                    id={field("region")}
                    value={region}
                    onChange={(e) => setRegion(e.target.value as Region)}
                    className={selectClass}
                  >
                    {REGION_COUNTRIES.map((country) => (
                      <optgroup key={country} label={COUNTRY_LABELS[country].fr}>
                        {regionsOfCountry(country).map((r) => (
                          <option key={r} value={r}>
                            {regionLabel(r)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="Autre">{regionLabel("Autre")}</option>
                  </select>
                </div>
              </div>
              {vintageError && (
                <p id={field("vintage-error")} className={`${errorClass} -mt-3`}>
                  {vintageError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={field("type")} className={labelClass}>
                    Nature du vin
                  </label>
                  <select
                    id={field("type")}
                    value={wineType}
                    onChange={(e) => setWineType(e.target.value as WineTypeCode | "")}
                    aria-invalid={Boolean(wineTypeError)}
                    aria-describedby={wineTypeError ? field("type-error") : undefined}
                    className={selectClass}
                  >
                    {!derivedType && <option value="">Choisir…</option>}
                    {ALL_WINE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {WINE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={field("format")} className={labelClass}>
                    Format
                  </label>
                  <select
                    id={field("format")}
                    value={format}
                    onChange={(e) => setFormat(e.target.value as BottleFormat)}
                    className={selectClass}
                  >
                    {FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {wineTypeError && (
                <p id={field("type-error")} className={`${errorClass} -mt-3`}>
                  {wineTypeError} Seuls les vins et champagnes peuvent être mis en vente.
                </p>
              )}
            </>
          )}

          {/* Prix */}
          <div>
            <label htmlFor={field("price")} className={labelClass}>
              Prix de vente unitaire
            </label>
            <div className="relative">
              <Input
                id={field("price")}
                data-autofocus={isCreate ? undefined : true}
                type="number"
                inputMode="decimal"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                min={MIN_PRICE_EUR}
                step="0.01"
                required
                aria-invalid={Boolean(priceError)}
                aria-describedby={`${field("price-hint")}${priceError ? ` ${field("price-error")}` : ""}`}
                className="border-surface-border pr-14"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate font-mono" aria-hidden="true">
                EUR
              </span>
            </div>
            {priceError && (
              <p id={field("price-error")} role="alert" className={errorClass}>
                {priceError}
              </p>
            )}
            <p id={field("price-hint")} className="text-[11px] text-slate mt-1.5 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-gold" aria-hidden="true" />
              {isCreate ? (
                <>
                  Repère : votre valeur déclarée{" "}
                  <span className="font-mono font-semibold text-charcoal ml-1">
                    {suggestedPrice && suggestedPrice > 0 ? formatEur(suggestedPrice) : "non renseignée"}
                  </span>
                  <span className="ml-1">(pas une cote de marché)</span>
                </>
              ) : (
                <>Prix minimum : {MIN_PRICE_EUR} € par bouteille</>
              )}
            </p>
          </div>

          {/* Quantité */}
          <div>
            <label htmlFor={field("qty")} className={labelClass}>
              Quantité
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Retirer une bouteille"
                className="w-8 h-8 rounded-lg border border-surface-border flex items-center justify-center text-slate hover:text-charcoal hover:border-wine/30 transition-colors disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <input
                id={field("qty")}
                type="number"
                min={1}
                max={maxQuantity}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.trunc(Number(e.target.value)) || 1)}
                aria-describedby={field("qty-hint")}
                className="w-14 h-8 rounded-lg border border-surface-border text-center text-base font-bold text-charcoal font-mono focus:outline-none focus:ring-2 focus:ring-wine/20"
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                disabled={quantity >= maxQuantity}
                aria-label="Ajouter une bouteille"
                className="w-8 h-8 rounded-lg border border-surface-border flex items-center justify-center text-slate hover:text-charcoal hover:border-wine/30 transition-colors disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span id={field("qty-hint")} className="text-xs text-slate">
                {bottle
                  ? `/ ${bottle.quantite} en cave`
                  : target.mode === "edit" && target.maxQuantity
                    ? `/ ${target.maxQuantity} en cave`
                    : "bouteille(s)"}
              </span>
            </div>
            {!quantityValid && (
              <p className={errorClass} role="alert">
                La quantité doit être comprise entre 1 et {maxQuantity}.
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <label htmlFor={field("description")} className={labelClass}>
              Description <span className="normal-case tracking-normal text-slate/70">(facultatif)</span>
            </label>
            <textarea
              id={field("description")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={5000}
              rows={3}
              placeholder="État de l'étiquette, niveau, conditions de conservation…"
              className="w-full rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-charcoal placeholder:text-slate/70 focus:outline-none focus:ring-2 focus:ring-wine/20 focus:border-wine/30"
            />
          </div>

          {/* Récapitulatif */}
          <div className="bg-surface-bg rounded-xl border border-surface-border p-4 space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate">Prix unitaire</span>
              <span className="font-mono font-medium text-charcoal">{priceError ? "—" : formatEur(unitPrice, { precise: true })}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate">Commission (5 %)</span>
              <span className="font-mono text-slate">{priceError ? "—" : `− ${formatEur(commission, { precise: true })}`}</span>
            </div>
            <div className="flex items-center justify-between text-sm border-t border-surface-border pt-2.5">
              <span className="font-semibold text-charcoal">Revenu net / btl.</span>
              <span className="font-mono font-bold text-green-700">{priceError ? "—" : formatEur(net, { precise: true })}</span>
            </div>
            {quantity > 1 && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-charcoal">Total net ({quantity} btl.)</span>
                <span className="font-mono font-bold text-green-700">
                  {priceError ? "—" : formatEur(net * quantity, { precise: true })}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 px-6 pb-6">
          <Button
            type="button"
            variant="outline"
            className="flex-1 border-surface-border text-slate rounded-full"
            onClick={onClose}
            disabled={submitting}
          >
            Annuler
          </Button>
          <Button
            type="submit"
            className="flex-1 bg-wine hover:bg-wine-hover text-white rounded-full"
            disabled={invalid || submitting}
          >
            {isCreate ? (
              <ShoppingCart className="w-4 h-4 mr-2" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4 mr-2" aria-hidden="true" />
            )}
            {submitting ? "Envoi…" : isCreate ? "Publier" : "Enregistrer"}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
