"use client";

import React, { useId, useState } from "react";
import { BookOpen, ExternalLink, Grape, Hourglass, RefreshCw, SearchX, UtensilsCrossed } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { useLiveQuery } from "@/lib/realtime";
import {
  fetchWineProfile,
  type Bottle,
  type DrinkWindow,
  type WineFlavorProfile,
  type WineProfile,
  type WineProfileCandidate,
  type WineProfileLanguage,
} from "@/lib/api";

/**
 * Fiche du vin (grapeminds) d'une bouteille de cave : chargée une fois à
 * l'ouverture de la page, sans actualisation périodique ni au retour sur
 * l'onglet (chaque consultation coûte du quota grapeminds). Le membre peut
 * corriger le rapprochement en choisissant un autre candidat. Un
 * rapprochement incertain s'affiche « à confirmer » : nom du vin proposé,
 * sans sa fiche, tant que le membre ne l'a pas confirmé ou corrigé (#220).
 * Les textes sont demandés dans la langue de l'utilisateur.
 */

const PROFILE_LANGUAGES: readonly WineProfileLanguage[] = ["fr", "en", "es", "de", "it", "pt"];

/** Langue de l'utilisateur (attribut `lang` du document), `fr` par défaut. */
export function userWineProfileLanguage(): WineProfileLanguage {
  const raw = typeof document === "undefined" ? "" : document.documentElement.lang;
  const code = raw.trim().slice(0, 2).toLowerCase();
  return (PROFILE_LANGUAGES as readonly string[]).includes(code) ? (code as WineProfileLanguage) : "fr";
}

const COLOR_LABELS: Record<string, string> = {
  red: "Rouge",
  white: "Blanc",
  rose: "Rosé",
  "rosé": "Rosé",
  orange: "Orange",
};

const SUB_TYPE_LABELS: Record<string, string> = {
  still: "tranquille",
  sparkling: "effervescent",
  fortified: "muté",
  sweet: "liquoreux",
};

const FLAVOR_LABELS: { key: keyof WineFlavorProfile; label: string }[] = [
  { key: "sweetness", label: "Sucrosité" },
  { key: "acidity", label: "Acidité" },
  { key: "tannins", label: "Tanins" },
  { key: "alcohol", label: "Alcool" },
  { key: "body", label: "Corps" },
  { key: "finish", label: "Longueur" },
];

/** Échelle observée dans les réponses grapeminds : 1 à 10. */
const FLAVOR_SCALE = 10;

const STATE_TITLES: Record<Exclude<WineProfile["status"], "ok">, string> = {
  "non-configure": "Fiche du vin non activée",
  introuvable: "Vin introuvable chez grapeminds",
  "quota-epuise": "Quota de consultations atteint",
  "non-autorise": "Accès grapeminds refusé",
  indisponible: "grapeminds momentanément indisponible",
};

function colorLabel(color: string | null): string | null {
  if (!color) return null;
  return COLOR_LABELS[color.toLowerCase()] ?? color;
}

function wineKind(profile: WineProfile): string | null {
  const match = profile.match;
  if (!match) return null;
  const color = colorLabel(match.color);
  const subType = match.subType ? (SUB_TYPE_LABELS[match.subType] ?? match.subType) : null;
  return [color, subType].filter(Boolean).join(" ") || null;
}

function candidateLabel(candidate: WineProfileCandidate): string {
  const color = colorLabel(candidate.color);
  return color ? `${candidate.displayName} (${color.toLowerCase()})` : candidate.displayName;
}

function Attribution({ profile }: { profile: WineProfile | null }) {
  const remaining = profile?.quota?.monthlyRemaining;
  return (
    <p className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-slate">
      <a
        href={profile?.attribution.url ?? "https://grapeminds.eu"}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
      >
        {profile?.attribution.label ?? "Données grapeminds"}
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
        <span className="sr-only">(nouvel onglet)</span>
      </a>
      {typeof remaining === "number" && (
        <span className="label">
          {remaining} consultation{remaining > 1 ? "s" : ""} grapeminds restante{remaining > 1 ? "s" : ""} ce mois-ci
        </span>
      )}
    </p>
  );
}

function FlavorBars({ profile }: { profile: WineFlavorProfile }) {
  const values = FLAVOR_LABELS.map((item) => ({ ...item, value: profile[item.key] }));
  // Échelle inattendue : valeurs brutes, sans barre trompeuse.
  const scaled = values.every((item) => item.value === null || (item.value >= 0 && item.value <= FLAVOR_SCALE));
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {values.map((item) => (
        <div key={item.key}>
          <div className="mb-1 flex justify-between text-xs">
            <dt className="text-slate">{item.label}</dt>
            <dd className="font-mono tabular-nums text-ink">
              {item.value === null ? "—" : scaled ? `${item.value}/${FLAVOR_SCALE}` : item.value}
            </dd>
          </div>
          {scaled && (
            <div
              className="h-1 w-full overflow-hidden rounded-full bg-paper-deep"
              role="progressbar"
              aria-label={item.label}
              aria-valuemin={0}
              aria-valuemax={FLAVOR_SCALE}
              aria-valuenow={item.value ?? undefined}
            >
              <div
                className="h-full rounded-full bg-wine"
                style={{ width: `${item.value === null ? 0 : (item.value / FLAVOR_SCALE) * 100}%` }}
              />
            </div>
          )}
        </div>
      ))}
    </dl>
  );
}

function DrinkWindowBlock({
  profile,
  genericWindow,
  onRetry,
}: {
  profile: WineProfile;
  genericWindow?: DrinkWindow | null;
  onRetry: () => void;
}) {
  const drink = profile.drinkWindow;
  return (
    <div>
      <h4 className="label mb-2.5 flex items-center gap-1.5 text-slate">
        <Hourglass className="h-3.5 w-3.5" aria-hidden="true" />
        Fenêtre de dégustation
      </h4>
      {drink && !drink.generating && (drink.fromYear !== null || drink.toYear !== null) ? (
        <>
          <p className="figure text-3xl text-ink">
            {drink.fromYear ?? "?"} – {drink.toYear ?? "?"}
            <span className="label ml-2 align-middle text-slate">source grapeminds</span>
          </p>
          {drink.statement && <p className="mt-1 text-xs leading-relaxed text-slate">{drink.statement}</p>}
        </>
      ) : drink?.generating ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-slate">Fenêtre en cours de génération, réessayez dans 30 s.</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line px-3 text-xs font-medium text-ink transition-colors hover:border-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Réessayer
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate">{profile.drinkWindowNote ?? "Aucune fenêtre de dégustation publiée pour ce vin."}</p>
      )}
      {genericWindow && (
        <p className="mt-3 border-t border-line pt-2 text-xs text-slate">
          Estimation générique (par région, sans source) : {genericWindow.from} – {genericWindow.to}
        </p>
      )}
    </div>
  );
}

export function WineProfileCard({
  bottle,
  genericWindow,
  lang: langProp,
}: {
  bottle: Bottle;
  genericWindow?: DrinkWindow | null;
  /** Langue des textes grapeminds ; par défaut celle du document (`fr`). */
  lang?: WineProfileLanguage;
}) {
  const selectId = useId();
  // Vin choisi par le membre et candidats de la recherche initiale (conservés pour pouvoir revenir).
  const [choice, setChoice] = useState<{ id: number; candidates: WineProfileCandidate[] } | null>(null);
  const appellation = bottle.appellation?.trim() || undefined;
  const lang = langProp ?? userWineProfileLanguage();

  const query = useLiveQuery<WineProfile>({
    key: `wine-profile:${bottle.nom}:${bottle.millesime}:${appellation ?? ""}:${choice?.id ?? ""}:${lang}`,
    fetcher: () =>
      fetchWineProfile({
        name: bottle.nom,
        vintage: bottle.millesime,
        ...(appellation ? { appellation } : {}),
        ...(choice ? { id: choice.id } : {}),
        lang,
      }),
    // Quota grapeminds : un seul appel à l'ouverture, aucun rechargement automatique.
    pollMs: 0,
    refetchOnFocus: false,
  });
  const profile = query.loading ? null : query.data;
  const error = query.error && !profile ? query.error.message : null;
  const candidates = choice?.candidates ?? profile?.candidates ?? [];
  const match = profile?.match ?? null;

  // Rapprochement incertain : le vin proposé n'est jamais présenté comme celui de la bouteille.
  const toConfirm = match?.confidence === "incertain";

  function choose(rawId: string) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0 || id === match?.id) return;
    setChoice({ id, candidates });
  }

  /** Le membre confirme le vin proposé : rechargé comme « choisi » (fiche et fenêtre déjà en cache serveur). */
  function confirm() {
    if (match) setChoice({ id: match.id, candidates });
  }

  const picker =
    candidates.length > 1 || (candidates.length === 1 && candidates[0].id !== match?.id) ? (
      <div className="mt-3">
        <label htmlFor={selectId} className="label mb-1.5 block text-slate">
          {match ? "Ce n'est pas ce vin ?" : "Choisissez le bon vin"}
        </label>
        <select
          id={selectId}
          value={match ? String(match.id) : ""}
          onChange={(event) => choose(event.target.value)}
          disabled={query.loading}
          className="h-10 w-full max-w-md rounded-md border border-input bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:opacity-60"
        >
          {!match && <option value="">Sélectionner un vin…</option>}
          {match && !candidates.some((candidate) => candidate.id === match.id) && (
            <option value={String(match.id)}>{match.displayName}</option>
          )}
          {candidates.map((candidate) => (
            <option key={candidate.id} value={String(candidate.id)}>
              {candidateLabel(candidate)}
            </option>
          ))}
        </select>
      </div>
    ) : null;

  return (
    <Card className="gap-0 rounded-md border-line bg-card p-5 shadow-none sm:p-6" aria-busy={query.loading}>
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-ink">Fiche du vin</h3>
          <p className="label mt-1 text-slate">Cépages · profil · apogée</p>
        </div>
        <BookOpen className="h-4 w-4 text-slate" aria-hidden="true" />
      </div>

      {error && <DataNotice kind="error" description={error} onRetry={() => void query.refresh()} />}

      {!profile && !error && <EmptyState compact icon={Grape} title="Recherche de la fiche du vin…" />}

      {profile && profile.status !== "ok" && (
        <>
          <EmptyState
            compact
            icon={profile.status === "quota-epuise" ? Hourglass : SearchX}
            title={STATE_TITLES[profile.status]}
            description={profile.message ?? undefined}
          />
          {picker}
        </>
      )}

      {profile && profile.status === "ok" && match && toConfirm && (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="amber" className="rounded-full">À confirmer</Badge>
            <p className="text-sm text-ink">
              Vin proposé : <span className="font-semibold">{match.displayName}</span>
            </p>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate">
            {profile.message ??
              "Rapprochement à confirmer : ce vin n'est peut-être pas celui de votre bouteille."}{" "}
            Sa fiche n&apos;est affichée qu&apos;après votre confirmation.
          </p>
          <button
            type="button"
            onClick={confirm}
            disabled={query.loading}
            className="mt-3 inline-flex min-h-10 items-center justify-center rounded-md bg-wine px-4 text-sm font-medium text-paper-hi transition-colors hover:bg-wine-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:opacity-60"
          >
            C&apos;est bien ce vin
          </button>
          {picker}
        </div>
      )}

      {profile && profile.status === "ok" && match && !toConfirm && (
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="display text-2xl text-ink sm:text-[1.75rem]">{match.displayName}</p>
              <Badge className="rounded-full border-transparent bg-status-good/10 text-status-good">
                {match.confidence === "choisi" ? "Vin choisi" : "Rapprochement probable"}
              </Badge>
            </div>
            <p className="label mt-2 text-slate">
              {[match.producer, wineKind(profile), match.region, match.country?.toUpperCase()].filter(Boolean).join(" · ")}
            </p>
            {picker}
          </div>

          {profile.grapes.length > 0 && (
            <div>
              <h4 className="label mb-2.5 flex items-center gap-1.5 text-slate">
                <Grape className="h-3.5 w-3.5" aria-hidden="true" />
                Cépages
              </h4>
              <ul className="flex flex-wrap gap-1.5">
                {profile.grapes.map((grape) => (
                  <li key={grape}>
                    <Badge variant="outline" className="rounded-full border-line font-normal text-ink">{grape}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {profile.description && (
            <div>
              <p className="max-w-[68ch] text-sm leading-relaxed text-ink">{profile.description}</p>
              {profile.contentLanguage && profile.contentLanguage !== lang && (
                <p className="mt-1 text-xs text-slate">
                  {lang === "fr"
                    ? "Texte pas encore traduit en français par grapeminds"
                    : `Texte pas encore traduit dans votre langue (${lang}) par grapeminds`}
                  {" "}: la traduction sera proposée lors d&apos;une prochaine consultation.
                </p>
              )}
            </div>
          )}

          {profile.tastingNotes && (
            <details>
              <summary className="label cursor-pointer text-ink hover:text-wine">Notes de dégustation</summary>
              <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-slate">{profile.tastingNotes}</p>
            </details>
          )}

          <div className="grid grid-cols-1 gap-6 border-t border-line pt-5 md:grid-cols-2 md:gap-8">
            <div>
              <h4 className="label mb-2.5 text-slate">Profil gustatif</h4>
              {profile.flavorProfile ? (
                <FlavorBars profile={profile.flavorProfile} />
              ) : (
                <p className="text-xs text-slate">Profil gustatif non publié pour ce vin.</p>
              )}
            </div>
            <DrinkWindowBlock profile={profile} genericWindow={genericWindow} onRetry={() => void query.refresh()} />
          </div>

          {profile.pairings.length > 0 && (
            <div>
              <h4 className="label mb-2.5 flex items-center gap-1.5 text-slate">
                <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                Accords mets-vins
              </h4>
              <ul className="divide-y divide-line text-sm leading-relaxed text-ink [&>li]:py-2">
                {profile.pairings.map((pairing) => (
                  <li key={pairing}>{pairing}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <Attribution profile={profile} />
    </Card>
  );
}
