"use client";

import React, { useState } from "react";
import { Loader2, Pencil, X } from "lucide-react";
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
import { parseDeclaredValue } from "@/components/dashboard/ScanBottleDialog";
import {
  BOTTLE_FORMAT_CODES,
  CAPSULE_CONDITIONS,
  CAPSULE_LABELS,
  FieldHint,
  FORMAT_LABELS,
  LABEL_CONDITION_LABELS,
  LABEL_CONDITIONS,
  MAX_BOTTLE_QUANTITY,
  parseQuantity,
  RegionSelect,
  selectClassName,
  STORAGE_HISTORIES,
  STORAGE_HISTORY_LABELS,
  ULLAGE_LABELS,
  ULLAGE_LEVELS,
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

function formOf(bottle: Bottle): Form {
  const condition = bottle.condition ?? {};
  return {
    nom: bottle.nom,
    appellation: bottle.appellation,
    region: bottle.region,
    millesime: bottle.millesime,
    quantite: String(bottle.quantite),
    valeur: bottle.valeurUnitaire > 0 ? String(bottle.valeurUnitaire) : "",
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
  const [form, setForm] = useState<Form>(() => formOf(bottle));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  const quantity = parseQuantity(form.quantite);
  const declared = parseDeclaredValue(form.valeur);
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
      setError(err instanceof Error ? err.message : "La modification n'a pas pu être enregistrée.");
    } finally {
      setSaving(false);
    }
  };

  const label = (id: string, text: string) => (
    <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate">
      {text}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-bottle-title"
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-border px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-wine/10">
              <Pencil className="h-4 w-4 text-wine" aria-hidden="true" />
            </div>
            <h2 id="edit-bottle-title" className="text-base font-semibold text-charcoal">
              Modifier la bouteille
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-2 text-slate transition-colors hover:bg-surface-bg hover:text-charcoal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="space-y-4 overflow-y-auto p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div>
            {label("edit-nom", "Nom du vin")}
            <Input id="edit-nom" value={form.nom} maxLength={200} onChange={(e) => set("nom", e.target.value)} />
          </div>
          <div>
            {label("edit-appellation", "Appellation")}
            <Input id="edit-appellation" value={form.appellation} maxLength={200} onChange={(e) => set("appellation", e.target.value)} />
          </div>
          <RegionSelect idPrefix="edit" value={form.region} onChange={(region) => set("region", region)} />
          {form.region === "" && <FieldHint>Choisissez le pays puis la région.</FieldHint>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              {label("edit-millesime", "Millésime")}
              <Input id="edit-millesime" value={form.millesime} maxLength={4} placeholder="2015 ou NV" onChange={(e) => set("millesime", e.target.value)} />
              {!millesimeValid && <FieldHint tone="error">Année à 4 chiffres ou « NV ».</FieldHint>}
            </div>
            <div>
              {label("edit-quantite", "Quantité")}
              <Input
                id="edit-quantite"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_BOTTLE_QUANTITY}
                value={form.quantite}
                onChange={(e) => set("quantite", e.target.value)}
              />
              {"error" in quantity && <FieldHint tone="error">{quantity.error}</FieldHint>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              {label("edit-format", "Format")}
              <select id="edit-format" className={selectClassName} value={form.format} onChange={(e) => set("format", e.target.value as Form["format"])}>
                <option value="">Bouteille (75 cl)</option>
                {BOTTLE_FORMAT_CODES.filter((code) => code !== "bouteille").map((code) => (
                  <option key={code} value={code}>
                    {FORMAT_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {label("edit-valeur", "Valeur déclarée (€ / bouteille)")}
              <Input id="edit-valeur" inputMode="decimal" value={form.valeur} placeholder="Facultatif" onChange={(e) => set("valeur", e.target.value)} />
              {declared === null && <FieldHint tone="error">Montant invalide.</FieldHint>}
            </div>
          </div>

          <div>
            {label("edit-emplacement", "Emplacement")}
            <Input
              id="edit-emplacement"
              value={form.emplacement}
              maxLength={MAX_EMPLACEMENT_LENGTH}
              placeholder="Cave, casier B3"
              onChange={(e) => set("emplacement", e.target.value)}
            />
          </div>

          <fieldset className="space-y-3 rounded-xl border border-surface-border p-4">
            <legend className="px-1 text-xs font-semibold text-charcoal">État et provenance</legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                {label("edit-ullage", "Niveau")}
                <select id="edit-ullage" className={selectClassName} value={form.ullage} onChange={(e) => set("ullage", e.target.value as Form["ullage"])}>
                  <option value="">Non renseigné</option>
                  {ULLAGE_LEVELS.map((code) => (
                    <option key={code} value={code}>
                      {ULLAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-etiquette", "Étiquette")}
                <select id="edit-etiquette" className={selectClassName} value={form.labelCondition} onChange={(e) => set("labelCondition", e.target.value as Form["labelCondition"])}>
                  <option value="">Non renseignée</option>
                  {LABEL_CONDITIONS.map((code) => (
                    <option key={code} value={code}>
                      {LABEL_CONDITION_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-capsule", "Capsule")}
                <select id="edit-capsule" className={selectClassName} value={form.capsuleCondition} onChange={(e) => set("capsuleCondition", e.target.value as Form["capsuleCondition"])}>
                  <option value="">Non renseignée</option>
                  {CAPSULE_CONDITIONS.map((code) => (
                    <option key={code} value={code}>
                      {CAPSULE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                {label("edit-provenance", "Conservation")}
                <select id="edit-provenance" className={selectClassName} value={form.storageHistory} onChange={(e) => set("storageHistory", e.target.value as Form["storageHistory"])}>
                  <option value="">Non renseignée</option>
                  {STORAGE_HISTORIES.map((code) => (
                    <option key={code} value={code}>
                      {STORAGE_HISTORY_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-charcoal">
              <input type="checkbox" checked={form.owc} onChange={(e) => set("owc", e.target.checked)} />
              Caisse bois d&apos;origine
            </label>
          </fieldset>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Enregistrer
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
