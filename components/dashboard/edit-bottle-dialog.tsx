"use client";

import React, { useState } from "react";
import { Loader2, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateBottle, type Bottle } from "@/lib/api";
import type { Region } from "@/backend/src/shared/regions";
import {
  MAX_EMPLACEMENT_LENGTH,
  type BottleCondition,
  type BottleFormatCode,
  type CapsuleCondition,
  type LabelCondition,
  type StorageHistory,
  type UllageLevel,
} from "@/backend/src/shared/types";
import { useFormat } from "@/components/dashboard/format";
import {
  BOTTLE_FORMAT_CODES,
  CAPSULE_CONDITIONS,
  FieldHint,
  LABEL_CONDITIONS,
  MAX_BOTTLE_QUANTITY,
  parseQuantity,
  RegionSelect,
  selectClassName,
  STORAGE_HISTORIES,
  ULLAGE_LEVELS,
  useAmountFeedback,
  useQuantityError,
} from "@/components/dashboard/bottle-fields";

/**
 * Écran « Modifier la bouteille » (#256) : nom, appellation, région,
 * millésime, quantité, valeur déclarée, format, emplacement, état et
 * provenance, enregistrés par `PUT /bottles/:id`. L'état est fusionné côté
 * serveur : seules les informations modifiées remplacent les anciennes.
 * Toute erreur du serveur s'affiche dans la fenêtre.
 */

interface Form {
  nom: string;
  appellation: string;
  region: Region | "";
  millesime: string;
  quantite: string;
  valeur: string;
  format: BottleFormatCode | "";
  emplacement: string;
  ullage: UllageLevel | "";
  labelCondition: LabelCondition | "";
  capsuleCondition: CapsuleCondition | "";
  storageHistory: StorageHistory | "";
  owc: boolean;
}

/** Fiche pré-remplie ; le montant s'écrit dans la langue de la saisie (es 1250.5 → « 1250,5 », #202). */
function formOf(bottle: Bottle, formatAmountInput: (value: number) => string): Form {
  const condition = bottle.condition ?? {};
  return {
    nom: bottle.nom,
    appellation: bottle.appellation,
    region: bottle.region,
    millesime: bottle.millesime,
    quantite: String(bottle.quantite),
    valeur: bottle.valeurUnitaire > 0 ? formatAmountInput(bottle.valeurUnitaire) : "",
    format: bottle.format ?? "",
    emplacement: bottle.emplacement ?? "",
    ullage: condition.ullage ?? "",
    labelCondition: condition.labelCondition ?? "",
    capsuleCondition: condition.capsuleCondition ?? "",
    storageHistory: condition.storageHistory ?? "",
    owc: condition.owc ?? false,
  };
}

/** Champs d'état modifiés seulement : le serveur garde les autres (#256). */
export function conditionChanges(before: BottleCondition | undefined, form: Form): BottleCondition | undefined {
  const current = before ?? {};
  const changes: BottleCondition = {};
  if (form.ullage && form.ullage !== current.ullage) changes.ullage = form.ullage;
  if (form.labelCondition && form.labelCondition !== current.labelCondition) changes.labelCondition = form.labelCondition;
  if (form.capsuleCondition && form.capsuleCondition !== current.capsuleCondition) changes.capsuleCondition = form.capsuleCondition;
  if (form.storageHistory && form.storageHistory !== current.storageHistory) changes.storageHistory = form.storageHistory;
  if (form.owc !== (current.owc ?? false)) changes.owc = form.owc;
  return Object.keys(changes).length > 0 ? changes : undefined;
}

const MILLESIME = /^(\d{4}|NV)$/i;

export function EditBottleDialog({
  bottle,
  onClose,
  onSaved,
}: {
  bottle: Bottle;
  onClose: () => void;
  onSaved: (bottle: Bottle) => void;
}) {
  const t = useTranslations("bottleFields");
  const quantityError = useQuantityError();
  const amountFeedback = useAmountFeedback();
  const { parseAmount, formatAmountInput } = useFormat();
  const [form, setForm] = useState<Form>(() => formOf(bottle, formatAmountInput));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  const quantity = parseQuantity(form.quantite);
  // Montant lu selon la langue (#202) : la valeur retenue s'affiche avant l'enregistrement.
  const declaredParsed = parseAmount(form.valeur);
  const declared = declaredParsed.ok ? declaredParsed.value : null;
  const declaredFeedback = amountFeedback(declaredParsed);
  const millesimeValid = MILLESIME.test(form.millesime.trim());
  const valid =
    form.nom.trim().length > 0 && form.region !== "" && millesimeValid && "value" in quantity && declared !== null;

  const save = async () => {
    if (!valid || !("value" in quantity) || form.region === "") return;
    setSaving(true);
    setError(null);
    try {
      const condition = conditionChanges(bottle.condition, form);
      const saved = await updateBottle(bottle.id, {
        nom: form.nom.trim(),
        appellation: form.appellation.trim() || form.nom.trim(),
        region: form.region,
        millesime: form.millesime.trim().toUpperCase(),
        quantite: quantity.value,
        valeurUnitaire: declared ?? 0,
        // « Bouteille (75 cl) » choisie après un autre format : on envoie « bouteille », le serveur efface la colonne.
        ...(form.format || bottle.format ? { format: form.format || "bouteille" } : {}),
        // Emplacement vidé : chaîne vide, le serveur l'efface.
        ...(form.emplacement.trim() || bottle.emplacement ? { emplacement: form.emplacement.trim() } : {}),
        ...(condition ? { condition } : {}),
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("edit.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const label = (id: string, text: string) => (
    <label htmlFor={id} className="label mb-1.5 block text-slate">
      {text}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-bottle-title"
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-md border border-line bg-card shadow-[0_24px_60px_-20px_rgba(16,12,11,0.55)]"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Pencil className="h-4 w-4 shrink-0 text-wine" aria-hidden="true" />
            <h2 id="edit-bottle-title" className="display text-2xl text-ink">
              {t("edit.title")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("edit.close")}
            className="rounded-md p-2 text-slate transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="space-y-4 overflow-y-auto p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div>
            {label("edit-nom", t("edit.name"))}
            <Input id="edit-nom" value={form.nom} maxLength={200} onChange={(e) => set("nom", e.target.value)} />
          </div>
          <div>
            {label("edit-appellation", t("edit.appellation"))}
            <Input id="edit-appellation" value={form.appellation} maxLength={200} onChange={(e) => set("appellation", e.target.value)} />
          </div>
          <RegionSelect idPrefix="edit" value={form.region} onChange={(region) => set("region", region)} />
          {form.region === "" && <FieldHint>{t("edit.regionHint")}</FieldHint>}

          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              {label("edit-millesime", t("edit.vintage"))}
              <Input id="edit-millesime" value={form.millesime} maxLength={4} placeholder={t("edit.vintagePlaceholder")} onChange={(e) => set("millesime", e.target.value)} />
              {!millesimeValid && <FieldHint tone="error">{t("edit.vintageInvalid")}</FieldHint>}
            </div>
            <div>
              {label("edit-quantite", t("edit.quantity"))}
              <Input
                id="edit-quantite"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_BOTTLE_QUANTITY}
                value={form.quantite}
                onChange={(e) => set("quantite", e.target.value)}
              />
              {"error" in quantity && <FieldHint tone="error">{quantityError(quantity.error)}</FieldHint>}
            </div>
          </div>

          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              {label("edit-format", t("edit.format"))}
              <select id="edit-format" className={selectClassName} value={form.format} onChange={(e) => set("format", e.target.value as Form["format"])}>
                <option value="">{t("format.bouteille")}</option>
                {BOTTLE_FORMAT_CODES.filter((code) => code !== "bouteille").map((code) => (
                  <option key={code} value={code}>
                    {t(`format.${code}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {label("edit-valeur", t("edit.declaredValue"))}
              <Input
                id="edit-valeur"
                inputMode="decimal"
                value={form.valeur}
                placeholder={t("edit.optional")}
                onChange={(e) => set("valeur", e.target.value)}
                aria-invalid={declared === null}
                aria-describedby={declaredFeedback ? "edit-valeur-aide" : undefined}
              />
              {declaredFeedback && (
                <FieldHint id="edit-valeur-aide" tone={declaredFeedback.tone}>
                  {declaredFeedback.text}
                </FieldHint>
              )}
            </div>
          </div>

          <div>
            {label("edit-emplacement", t("edit.location"))}
            <Input
              id="edit-emplacement"
              value={form.emplacement}
              maxLength={MAX_EMPLACEMENT_LENGTH}
              placeholder={t("edit.locationPlaceholder")}
              onChange={(e) => set("emplacement", e.target.value)}
            />
          </div>

          <fieldset className="space-y-3 rounded-md border border-line p-4">
            <legend className="label px-1.5 text-slate">{t("edit.condition")}</legend>
            <div className="grid grid-cols-2 items-end gap-3">
              <div>
                {label("edit-ullage", t("edit.ullage"))}
                <select id="edit-ullage" className={selectClassName} value={form.ullage} onChange={(e) => set("ullage", e.target.value as Form["ullage"])}>
                  <option value="">{t("edit.notSetMasculine")}</option>
                  {ULLAGE_LEVELS.map((code) => (
                    <option key={code} value={code}>
                      {t(`ullage.${code}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-etiquette", t("edit.label"))}
                <select id="edit-etiquette" className={selectClassName} value={form.labelCondition} onChange={(e) => set("labelCondition", e.target.value as Form["labelCondition"])}>
                  <option value="">{t("edit.notSet")}</option>
                  {LABEL_CONDITIONS.map((code) => (
                    <option key={code} value={code}>
                      {t(`labelCondition.${code}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-capsule", t("edit.capsule"))}
                <select id="edit-capsule" className={selectClassName} value={form.capsuleCondition} onChange={(e) => set("capsuleCondition", e.target.value as Form["capsuleCondition"])}>
                  <option value="">{t("edit.notSet")}</option>
                  {CAPSULE_CONDITIONS.map((code) => (
                    <option key={code} value={code}>
                      {t(`capsule.${code}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-provenance", t("edit.storage"))}
                <select id="edit-provenance" className={selectClassName} value={form.storageHistory} onChange={(e) => set("storageHistory", e.target.value as Form["storageHistory"])}>
                  <option value="">{t("edit.notSet")}</option>
                  {STORAGE_HISTORIES.map((code) => (
                    <option key={code} value={code}>
                      {t(`storage.${code}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="accent-wine" checked={form.owc} onChange={(e) => set("owc", e.target.checked)} />
              {t("edit.owc")}
            </label>
          </fieldset>

          {error && (
            <div role="alert" className="rounded-md bg-status-sell/10 px-3 py-2 text-xs leading-relaxed text-status-sell">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {t("edit.cancel")}
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {t("edit.save")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
