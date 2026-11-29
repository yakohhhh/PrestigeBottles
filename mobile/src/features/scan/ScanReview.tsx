import React, { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ErrorNotice, InfoNotice } from '../../components/common/StateViews';
import { displayMessage } from '../../api/errors';
import type { ApiClient } from '../../api/client';
import type { Bottle, ScanCandidate, ScanResult } from '../../api/types';
import { formatEur, regionLabel } from '../../utils/format';
import {
  DECISION_DISPLAY,
  buildBottleInput,
  displayedValuation,
  draftComplete,
  formatLabel,
  identificationLabel,
  initialDraftFrom,
  insufficientExplanation,
  millesimeValid,
  parseDeclaredValue,
  parseQuantity,
  quoteKey,
  quotedRange,
  scanQuoteKey,
  valuationExplanation,
  vintageHint,
  vintageMandatory,
  type Draft,
  type QuoteState,
} from './logic';

interface Props {
  result: ScanResult;
  previewUri?: string | null;
  api: Pick<ApiClient, 'scanQuote' | 'createBottle'>;
  onAdded: (bottle: Bottle) => void;
  onRescan: () => void;
}

const TONE_TO_BADGE = { success: 'success', warning: 'gold', danger: 'danger' } as const;

export function ScanReview({ result, previewUri, api, onAdded, onRescan }: Props) {
  const { scanData } = result;
  const [initialDraft] = useState<Draft>(() => initialDraftFrom(result));
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [selectedWineId, setSelectedWineId] = useState<string | null>(scanData.wineId ?? null);
  const [quote, setQuote] = useState<QuoteState | null>(null);
  const [declared, setDeclared] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quoteRef = useRef<string | null>(null);

  const mandatory = vintageMandatory(result);
  const candidates: ScanCandidate[] = scanData.candidates ?? [];
  const selectedCandidate = candidates.find((c) => c.wineId === selectedWineId) ?? null;
  const declaredValue = parseDeclaredValue(declared);
  const complete = draftComplete(result, draft, declared);
  const millesimeInvalid = draft.millesime.trim() !== '' && !millesimeValid(draft.millesime, mandatory);

  /** Cote par l'identifiant du vin, jamais avant le choix de la cuvée. */
  const requestQuote = (wineId: string | null, millesime: string) => {
    const key = quoteKey(wineId, millesime, mandatory);
    quoteRef.current = key;
    if (!key || !wineId || key === scanQuoteKey(result)) {
      setQuote(null);
      return;
    }
    setQuote({ key, valuation: null, loading: true });
    api
      .scanQuote(wineId, millesime.trim().toUpperCase(), scanData.format?.format ?? null)
      .then((valuation) => {
        if (quoteRef.current === key) setQuote({ key, valuation, loading: false });
      })
      .catch((err) => {
        if (quoteRef.current === key) setQuote({ key, valuation: null, loading: false, error: displayMessage(err, 'Cote indisponible') });
      });
  };

  const selectCandidate = (candidate: ScanCandidate) => {
    setSelectedWineId(candidate.wineId);
    const next = { ...draft, nom: candidate.name, appellation: candidate.appellation ?? draft.appellation };
    setDraft(next);
    requestQuote(candidate.wineId, next.millesime);
  };

  const changeNom = (value: string) => {
    setDraft((d) => ({ ...d, nom: value }));
    // Nom modifié : le vin retenu ne correspond plus, sa cote non plus.
    if (selectedWineId && value.trim() !== (selectedCandidate?.name ?? initialDraft.nom).trim()) {
      setSelectedWineId(null);
      setQuote(null);
      quoteRef.current = null;
    }
  };

  const changeMillesime = (value: string) => {
    setDraft((d) => ({ ...d, millesime: value }));
    requestQuote(selectedWineId, value);
  };

  const { valuation, pendingReason } = displayedValuation(result, selectedWineId, draft.millesime, quote);
  const range = quotedRange(valuation);
  const insufficient = valuation && !range ? insufficientExplanation(valuation) : null;

  const confirm = async () => {
    if (!complete || declaredValue === null) return;
    setAdding(true);
    setError(null);
    try {
      const bottle = await api.createBottle(
        buildBottleInput({
          result,
          draft,
          initialDraft,
          quantite: parseQuantity(quantity),
          declaredValue,
          selectedWineId,
          selectedCandidate,
        }),
      );
      onAdded(bottle);
    } catch (err) {
      setError(displayMessage(err, "Erreur lors de l'ajout de la bouteille"));
    } finally {
      setAdding(false);
    }
  };

  const decision = scanData.decision ? DECISION_DISPLAY[scanData.decision.outcome] : null;
  const chips = [
    scanData.detectedVintage ? String(scanData.detectedVintage) : null,
    scanData.detectedAppellation !== 'Inconnu' ? scanData.detectedAppellation : null,
    scanData.detectedQuality !== 'Inconnu' ? scanData.detectedQuality : null,
    scanData.originLevel,
    scanData.agingMention,
    scanData.format ? formatLabel(scanData.format.volumeMl) : null,
  ].filter((chip): chip is string => !!chip);

  return (
    <View style={styles.container} testID="scan-review">
      <View style={styles.summary}>
        {previewUri ? <Image source={{ uri: previewUri }} style={styles.preview} alt="Étiquette scannée" accessibilityLabel="Étiquette scannée" /> : null}
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={2}>
            {draft.nom || 'Bouteille non identifiée'}
          </Text>
          {decision ? (
            <View style={styles.badgeRow} testID="scan-decision">
              <Badge label={decision.label} variant={TONE_TO_BADGE[decision.tone]} />
            </View>
          ) : null}
          {chips.length > 0 ? <Text style={styles.chips}>{chips.join(' · ')}</Text> : null}
          <Text style={styles.caption}>{identificationLabel(result)}</Text>
        </View>
      </View>

      {scanData.decision ? <Text style={styles.reason}>{scanData.decision.reason}</Text> : null}

      {scanData.outOfScope ? (
        <ErrorNotice
          title="Spiritueux : hors périmètre"
          message={`${
            scanData.identifiedBy === 'code-barres' ? 'Ce code-barres correspond à un spiritueux' : "Cette étiquette est celle d'un spiritueux"
          } : Prestige Bottles ne suit que les vins et champagnes, la bouteille ne peut pas être ajoutée.`}
        />
      ) : null}

      {scanData.decision?.outcome !== 'confirmer' && candidates.length > 0 ? (
        <View style={styles.section} accessibilityRole="radiogroup">
          <Text style={styles.sectionTitle}>{candidates.length > 1 ? 'Choisissez la cuvée' : 'Proposition à valider'}</Text>
          {candidates.map((candidate) => {
            const checked = selectedWineId === candidate.wineId;
            return (
              <Pressable
                key={candidate.wineId}
                onPress={() => selectCandidate(candidate)}
                style={[styles.candidate, checked && styles.candidateChecked]}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                testID={`candidate-${candidate.wineId}`}
              >
                <Feather name={checked ? 'check-circle' : 'circle'} size={16} color={checked ? colors.wine[700] : colors.text.disabled} />
                <View style={styles.flex}>
                  <Text style={styles.candidateName}>{candidate.name}</Text>
                  <Text style={styles.caption}>
                    {candidate.producer}
                    {candidate.appellation ? ` · ${candidate.appellation}` : ''} · {regionLabel(candidate.region)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.section}>
        <Input label="Nom du vin" value={draft.nom} onChangeText={changeNom} placeholder="Château, domaine ou cuvée" testID="draft-nom" />
        <Input
          label="Appellation"
          value={draft.appellation}
          onChangeText={(appellation) => setDraft((d) => ({ ...d, appellation }))}
          placeholder="ex. Saint-Joseph"
          testID="draft-appellation"
        />
        <Input
          label="Millésime"
          value={draft.millesime}
          onChangeText={changeMillesime}
          placeholder={mandatory ? '2018' : '2018 ou NV'}
          autoCapitalize="characters"
          maxLength={4}
          error={millesimeInvalid ? (mandatory ? 'Année à 4 chiffres (« NV » impossible pour cette mention).' : 'Année à 4 chiffres ou « NV ».') : undefined}
          testID="draft-millesime"
        />
        {vintageHint(result) ? <InfoNotice tone="warning" message={vintageHint(result)!} /> : null}
      </View>

      {range && valuation ? (
        <View style={styles.quote} testID="scan-quote">
          <Text style={styles.quoteLabel}>Cote de marché (ventes conclues)</Text>
          <Text style={styles.quoteMid}>{formatEur(range.mid)}</Text>
          <Text style={styles.quoteRange}>
            {formatEur(range.low)} – {formatEur(range.high)}
          </Text>
          <Text style={styles.caption}>{valuationExplanation(valuation)}</Text>
          {valuation.decision === 'indicatif' ? (
            <Text style={styles.caption}>Cote indicative : à confirmer par une expertise (confiance inférieure à 70/100).</Text>
          ) : null}
        </View>
      ) : insufficient ? (
        <View testID="cote-insuffisante">
          <InfoNotice tone="warning" title={insufficient.title} message={insufficient.detail} />
        </View>
      ) : (
        <View testID="cote-en-attente">
          <InfoNotice message={pendingReason ?? 'Choisissez la cuvée pour obtenir la cote.'} />
        </View>
      )}

      <View style={styles.section}>
        <Input
          label="Prix d'achat / valeur déclarée (€)"
          value={declared}
          onChangeText={setDeclared}
          keyboardType="decimal-pad"
          placeholder="Optionnel — ex. 25"
          error={declaredValue === null ? 'Saisissez un montant positif (ex. 25 ou 25,50).' : undefined}
          testID="draft-declared"
        />
        <Text style={styles.caption}>Votre prix d&apos;achat ou votre propre estimation. Laissez vide si inconnu : ce n&apos;est pas une cote de marché.</Text>
        <Input label="Nombre de bouteilles" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" maxLength={3} testID="draft-quantity" />
      </View>

      {error ? <ErrorNotice title="Ajout impossible" message={error} /> : null}

      <View style={styles.actions}>
        <Button title="Rescanner" variant="outline" onPress={onRescan} style={styles.flex} />
        <Button
          title="Ajouter à ma cave"
          variant="wine"
          onPress={confirm}
          loading={adding}
          disabled={!complete || adding}
          style={styles.flex}
          testID="scan-confirm"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.base },
  flex: { flex: 1 },
  summary: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  preview: { width: 72, height: 96, borderRadius: radius.md, backgroundColor: colors.slate[200] },
  name: { fontFamily: typography.families.heading, fontSize: typography.sizes.h3, color: colors.text.primary },
  badgeRow: { flexDirection: 'row', marginTop: spacing.xs },
  chips: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.text.secondary, marginTop: spacing.xs },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, marginTop: spacing.xxs, lineHeight: 17 },
  reason: { fontFamily: typography.families.body, fontSize: typography.sizes.bodyXs, color: colors.text.secondary, lineHeight: 18 },
  section: { gap: spacing.sm },
  sectionTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  candidate: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.primary,
  },
  candidateChecked: { borderColor: colors.wine[700], backgroundColor: colors.wine[50] },
  candidateName: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  quote: { padding: spacing.base, borderRadius: radius.lg, backgroundColor: colors.olive[50], borderWidth: 1, borderColor: colors.olive[200] },
  quoteLabel: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.olive[700] },
  quoteMid: { fontFamily: typography.families.display, fontSize: typography.sizes.d2, color: colors.text.primary, marginTop: spacing.xxs },
  quoteRange: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.secondary },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
