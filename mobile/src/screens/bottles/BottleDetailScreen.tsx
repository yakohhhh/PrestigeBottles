import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice, LoadingView } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { api } from '../../services';
import { invalidate, useApiQuery } from '../../hooks/useApiQuery';
import { displayMessage } from '../../api/errors';
import { parseDeclaredValue, parseQuantity } from '../../features/scan/logic';
import {
  AUTHENTICITY_LABELS,
  CONFIDENCE_LEVEL_LABELS,
  HORIZON_LABELS,
  OBSERVATION_KIND_LABELS,
  RECOMMENDATION_LABELS,
  formatDate,
  formatEur,
  formatNumber,
  formatPct,
  regionLabel,
} from '../../utils/format';
import type { BottleInsight, BottleMarketMatch } from '../../api/types';
import { LWIN_ATTRIBUTION } from '../../../../backend/src/market-data/contract';

type Props = {
  route: { params: { bottleId: string } };
  navigation: { goBack: () => void };
};

/** Millésime du référentiel dont la cote est montrée : approché = seulement après confirmation (#220). */
export function marketMatchView(match: BottleMarketMatch | null | undefined, confirmed: boolean) {
  if (!match) return { wineVintageId: null as string | null, pending: false };
  if (match.status === 'certain' || confirmed) return { wineVintageId: match.wineVintageId, pending: false };
  return { wineVintageId: null as string | null, pending: true };
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={styles.kvValue}>{value}</Text>
    </View>
  );
}

function ValuationCard({ insight, pendingMatch }: { insight: BottleInsight; pendingMatch: boolean }) {
  const { valuation } = insight;
  const hasQuote = !pendingMatch && valuation.basis === 'ventes-comparables' && valuation.estimatedMid !== null && valuation.status === 'valide';
  const count = valuation.stats.comparablesCount;
  return (
    <Card header="Cote de marché">
      {hasQuote ? (
        <View testID="bottle-quote">
          <Text style={styles.quoteMid}>{formatEur(valuation.estimatedMid)}</Text>
          <Text style={styles.quoteRange}>
            Fourchette {formatEur(valuation.estimatedLow)} – {formatEur(valuation.estimatedHigh)} par bouteille
          </Text>
          <Text style={styles.caption}>
            {`Basé sur ${formatNumber(count)} vente${count > 1 ? 's' : ''} comparable${count > 1 ? 's' : ''} conclue${count > 1 ? 's' : ''}`}
            {valuation.sources.length ? ` (${valuation.sources.join(', ')})` : ''} · au {formatDate(valuation.asOf)}
          </Text>
          {insight.bottle.quantite > 1 ? (
            <Text style={styles.caption}>
              {formatNumber(insight.bottle.quantite)} bouteilles : {formatEur((valuation.estimatedMid ?? 0) * insight.bottle.quantite)}
            </Text>
          ) : null}
        </View>
      ) : pendingMatch ? (
        <Text style={styles.caption}>La cote s&apos;affichera après confirmation du rapprochement ci-dessus.</Text>
      ) : (
        <InfoNotice
          title={valuation.status === 'suspendue' ? 'Cote suspendue' : 'Données insuffisantes'}
          message={
            valuation.statusReason ||
            valuation.insufficientReason ||
            "Aucune vente conclue récente ne permet d'établir une cote fiable pour cette référence. Nous ne publions pas d'estimation sans comparables."
          }
        />
      )}
    </Card>
  );
}

export function BottleDetailScreen({ route, navigation }: Props) {
  const { bottleId } = route.params;
  const insightQuery = useApiQuery(() => api.bottleInsight(bottleId), [bottleId], { topics: ['cellar'] });
  const historyQuery = useApiQuery(() => api.valuationHistory(bottleId), [bottleId], { topics: ['cellar'] });
  const [confirmed, setConfirmed] = useState(false);
  const insight = insightQuery.data;
  const matchView = marketMatchView(insight?.marketMatch, confirmed);
  const marketQuery = useApiQuery(() => api.marketWine(matchView.wineVintageId!), [matchView.wineVintageId], {
    enabled: !!matchView.wineVintageId,
  });

  const [editing, setEditing] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [declared, setDeclared] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const bottle = insight?.bottle;

  const startEdit = () => {
    if (!bottle) return;
    setQuantity(String(bottle.quantite));
    setDeclared(bottle.valeurUnitaire > 0 ? String(bottle.valeurUnitaire).replace('.', ',') : '');
    setActionError(null);
    setEditing(true);
  };

  const save = async () => {
    const value = parseDeclaredValue(declared);
    if (value === null) {
      setActionError('Saisissez un montant positif (ex. 25 ou 25,50).');
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await api.updateBottle(bottleId, { quantite: parseQuantity(quantity), valeurUnitaire: value });
      setEditing(false);
      invalidate('cellar');
    } catch (error) {
      setActionError(displayMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!bottle) return;
    Alert.alert('Retirer de la cave ?', `${bottle.nom} ${bottle.millesime} sera retirée de votre cave.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteBottle(bottleId);
            invalidate('cellar');
            navigation.goBack();
          } catch (error) {
            setActionError(displayMessage(error));
          }
        },
      },
    ]);
  };

  const back = (
    <TouchableOpacity onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10}>
      <Feather name="chevron-left" size={26} color={colors.text.primary} />
    </TouchableOpacity>
  );

  const wine = marketQuery.data?.wine;
  const sales = marketQuery.data?.sales ?? [];
  const offers = marketQuery.data?.offers ?? [];

  return (
    <Screen
      title={bottle?.nom ?? (insightQuery.loading ? 'Chargement…' : 'Bouteille')}
      subtitle={
        bottle
          ? [wine?.producerName, bottle.appellation !== bottle.nom ? bottle.appellation : null, regionLabel(bottle.region), `Millésime ${bottle.millesime}`]
              .filter(Boolean)
              .join(' · ')
          : undefined
      }
      left={back}
      refreshing={insightQuery.refreshing}
      onRefresh={() => {
        void insightQuery.refresh();
        void historyQuery.refresh();
      }}
      testID="bottle-detail"
    >
      {insightQuery.loading && !insight ? <LoadingView label="Analyse de la bouteille…" /> : null}
      {insightQuery.error && !insight ? <ErrorNotice title="Estimation indisponible" message={insightQuery.error} onRetry={() => void insightQuery.refresh()} /> : null}
      {actionError ? <ErrorNotice title="Action impossible" message={actionError} /> : null}

      {bottle && insight ? (
        <>
          <Card>
            <Row label="En cave" value={`${formatNumber(bottle.quantite)} bouteille${bottle.quantite > 1 ? 's' : ''}`} />
            <Row label="Valeur déclarée" value={bottle.valeurUnitaire > 0 ? `${formatEur(bottle.valeurUnitaire)} / bouteille` : 'Non renseignée'} />
            {wine && (wine.drinkFrom || wine.drinkTo) ? <Row label="À boire" value={`${wine.drinkFrom ?? '?'} – ${wine.drinkTo ?? '?'}`} /> : null}
            {bottle.barcode ? <Row label="Code-barres" value={bottle.barcode} /> : null}
            {editing ? (
              <View style={styles.editForm}>
                <Input label="Quantité" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" testID="edit-quantity" />
                <Input
                  label="Prix d'achat / valeur déclarée (€)"
                  value={declared}
                  onChangeText={setDeclared}
                  keyboardType="decimal-pad"
                  placeholder="Optionnel"
                  testID="edit-declared"
                />
                <View style={styles.actions}>
                  <Button title="Annuler" variant="outline" size="sm" onPress={() => setEditing(false)} />
                  <Button title="Enregistrer" variant="wine" size="sm" loading={saving} onPress={save} testID="edit-save" />
                </View>
              </View>
            ) : (
              <View style={styles.actions}>
                <Button title="Modifier" variant="outline" size="sm" onPress={startEdit} testID="edit-start" />
                <Button title="Retirer" variant="ghost" size="sm" onPress={remove} />
              </View>
            )}
          </Card>

          {insight.marketMatch && matchView.pending ? (
            <View style={styles.notice}>
              <InfoNotice
                tone="warning"
                title="Rapprochement à confirmer"
                message={`Cette bouteille ressemble à « ${insight.marketMatch.wineName} ${insight.marketMatch.vintage} » (similarité ${Math.round(
                  insight.marketMatch.confidence * 100,
                )} %), sans certitude qu'il s'agisse du même vin. Sa cote et son marché ne sont affichés qu'après votre confirmation.`}
              />
              <Button title="C'est bien ce vin" variant="outline" size="sm" onPress={() => setConfirmed(true)} testID="confirm-match" />
            </View>
          ) : insight.marketMatch && insight.marketMatch.wineName.trim().toLowerCase() !== bottle.nom.trim().toLowerCase() ? (
            <Text style={styles.caption}>
              {insight.marketMatch.status === 'a-confirmer' ? 'Rapprochement confirmé par vous : cote' : 'Cote'} et marché de la référence « {insight.marketMatch.wineName}{' '}
              {insight.marketMatch.vintage} ».
            </Text>
          ) : null}

          <ValuationCard insight={insight} pendingMatch={matchView.pending} />

          <Card header="Score de confiance">
            <ScoreBar score={insight.confidence.score} label={`Niveau ${CONFIDENCE_LEVEL_LABELS[insight.confidence.level].toLowerCase()}`} />
            {insight.confidence.reasons.map((reason) => (
              <Text key={reason} style={styles.bullet}>
                • {reason}
              </Text>
            ))}
          </Card>

          <Card header="Recommandation" headerRight={<Badge label={RECOMMENDATION_LABELS[insight.recommendation.action]} variant="wine" />}>
            <Text style={styles.caption}>Horizon : {HORIZON_LABELS[insight.recommendation.horizon]}</Text>
            {insight.recommendation.drinkWindow ? (
              <Text style={styles.caption}>
                Fenêtre de dégustation {insight.recommendation.drinkWindow.from}–{insight.recommendation.drinkWindow.to} : {insight.recommendation.drinkWindow.label}
              </Text>
            ) : null}
            {insight.recommendation.reasons.map((reason) => (
              <Text key={reason} style={styles.bullet}>
                • {reason}
              </Text>
            ))}
          </Card>

          <Card
            header="Authenticité"
            headerRight={
              <Badge
                label={AUTHENTICITY_LABELS[insight.authenticity.verdict]}
                variant={insight.authenticity.verdict === 'ok' ? 'success' : insight.authenticity.verdict === 'suspect' ? 'danger' : 'gold'}
              />
            }
          >
            {insight.authenticity.flags.length === 0 ? (
              <Text style={styles.caption}>Aucun signal d&apos;alerte sur les données de cette bouteille.</Text>
            ) : (
              insight.authenticity.flags.map((flag) => (
                <Text key={flag.code} style={styles.bullet}>
                  • {flag.message}
                </Text>
              ))
            )}
          </Card>

          {!matchView.pending && insight.valuation.comparablesUsed.length > 0 ? (
            <Card header="Ventes comparables retenues">
              {insight.valuation.comparablesUsed.slice(0, 10).map((sale, index) => (
                <View key={`${sale.source}-${sale.saleDate}-${index}`} style={styles.saleRow}>
                  <View style={styles.flex}>
                    <Text style={styles.saleTitle}>{sale.source}</Text>
                    <Text style={styles.caption}>
                      {formatDate(sale.saleDate)} · {sale.format}
                    </Text>
                  </View>
                  <Text style={styles.salePrice}>{formatEur(sale.normalizedPriceEur)}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          {matchView.wineVintageId ? (
            <Card header="Marché de la référence">
              {marketQuery.loading ? <LoadingView label="Recherche des ventes et des prix…" /> : null}
              {marketQuery.error ? <ErrorNotice message={marketQuery.error} onRetry={() => void marketQuery.refresh()} /> : null}
              {wine ? (
                <>
                  <Row label="Tendance 12 mois" value={formatPct(wine.trend12mPct)} />
                  <Row label="Dernière vente" value={wine.lastSaleEur ? `${formatEur(wine.lastSaleEur)} · ${formatDate(wine.lastSaleAt)}` : '—'} />
                  <Row label="Prix marchands" value={wine.retailMinEur ? `${formatEur(wine.retailMinEur)} – ${formatEur(wine.retailMaxEur)}` : '—'} />
                  {sales.slice(0, 5).map((sale) => (
                    <View key={sale.id} style={styles.saleRow}>
                      <View style={styles.flex}>
                        <Text style={styles.saleTitle}>{sale.venue ?? sale.sourceName}</Text>
                        <Text style={styles.caption}>
                          {OBSERVATION_KIND_LABELS[sale.kind] ?? sale.kind} · {formatDate(sale.observedAt)}
                        </Text>
                      </View>
                      <Text style={styles.salePrice}>{formatEur(sale.priceEur75cl)}</Text>
                    </View>
                  ))}
                  {offers.length > 0 ? <Text style={styles.caption}>{offers.length} offre(s) et prix marchands relevés : contexte, pas des ventes.</Text> : null}
                  {wine.lwin7 || wine.lwin11 ? <Text style={styles.attribution}>{LWIN_ATTRIBUTION.text}</Text> : null}
                </>
              ) : null}
            </Card>
          ) : null}

          <Card header="Historique de la cote">
            {historyQuery.loading ? <LoadingView /> : null}
            {historyQuery.error ? <ErrorNotice message={historyQuery.error} onRetry={() => void historyQuery.refresh()} /> : null}
            {historyQuery.data && historyQuery.data.filter((v) => v.basis === 'ventes-comparables').length === 0 ? (
              <Text style={styles.caption}>Aucune cote enregistrée : l&apos;historique se constitue à chaque nouvelle cote issue de ventes comparables.</Text>
            ) : null}
            {historyQuery.data
              ?.filter((version) => version.basis === 'ventes-comparables')
              .slice(-8)
              .reverse()
              .map((version) => (
                <View key={version.version} style={styles.saleRow}>
                  <Text style={[styles.caption, styles.flex]}>
                    {formatDate(version.recordedAt)} (v{version.version})
                  </Text>
                  <Text style={styles.salePrice}>{formatEur(version.estimatedMid)}</Text>
                </View>
              ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export default BottleDetailScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs, gap: spacing.md },
  kvLabel: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.tertiary },
  kvValue: { flexShrink: 1, textAlign: 'right', fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  quoteMid: { fontFamily: typography.families.display, fontSize: typography.sizes.d2, color: colors.wine[700] },
  quoteRange: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.secondary, marginTop: spacing.xxs },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, marginTop: spacing.xs, lineHeight: 17 },
  bullet: { fontFamily: typography.families.body, fontSize: typography.sizes.bodyXs, color: colors.text.secondary, marginTop: spacing.xs, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, justifyContent: 'flex-end' },
  editForm: { gap: spacing.sm, marginTop: spacing.md },
  notice: { gap: spacing.sm },
  saleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border.subtle, gap: spacing.md },
  saleTitle: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  salePrice: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  attribution: { fontFamily: typography.families.body, fontSize: typography.sizes.micro, color: colors.text.disabled, marginTop: spacing.sm },
});
