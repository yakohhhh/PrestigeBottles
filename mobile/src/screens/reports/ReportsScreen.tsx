import React, { useState } from 'react';
import { Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice, LoadingView } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { api } from '../../services';
import { invalidate, useApiQuery } from '../../hooks/useApiQuery';
import { displayMessage } from '../../api/errors';
import { REPORT_STATUS_LABELS, formatDate, formatEur, plural } from '../../utils/format';
import type { ValuationReport } from '../../api/types';

type Props = { navigation: { goBack: () => void } };

function ReportCard({ report }: { report: ValuationReport }) {
  const [open, setOpen] = useState(false);
  const bottles = report.lines.reduce((sum, line) => sum + line.quantite, 0);
  return (
    <Card>
      <TouchableOpacity onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={styles.name}>Rapport du {formatDate(report.createdAt)}</Text>
            <Text style={styles.caption}>
              {plural(bottles, 'bouteille')} · valeur de marché {formatEur(report.totalMarketValue)}
            </Text>
          </View>
          <Badge
            label={REPORT_STATUS_LABELS[report.status]}
            variant={report.status === 'certifie-expert' ? 'success' : report.status === 'rejete-expert' ? 'danger' : report.status === 'auto' ? 'neutral' : 'gold'}
          />
        </View>
      </TouchableOpacity>
      {report.status === 'en-attente-expert' ? (
        <Text style={styles.caption}>Valeur supérieure à {formatEur(report.expertThreshold)} : le rapport attend la signature d&apos;un expert.</Text>
      ) : null}
      {report.review ? (
        <Text style={styles.caption}>
          {report.review.decision === 'certifie' ? 'Certifié' : 'Rejeté'} par {report.review.expertName} ({report.review.accreditation}) le {formatDate(report.review.signedAt)}
        </Text>
      ) : null}
      {open ? (
        <Button
          title="Partager le rapport (JSON)"
          variant="outline"
          size="sm"
          onPress={() => void Share.share({ title: `Rapport ${report.id}`, message: JSON.stringify(report, null, 2) })}
          style={styles.share}
        />
      ) : null}
      {open
        ? report.lines.map((line) => (
            <View key={line.bottleId} style={styles.line}>
              <Text style={[styles.lineName, styles.flex]} numberOfLines={1}>
                {line.nom} {line.millesime} × {line.quantite}
              </Text>
              <Text style={styles.lineValue}>{line.valeurUnitaireMarche !== null ? formatEur(line.valeurUnitaireMarche * line.quantite) : 'Sans cote'}</Text>
            </View>
          ))
        : null}
    </Card>
  );
}

export function ReportsScreen({ navigation }: Props) {
  const query = useApiQuery(() => api.reports(), [], { topics: ['reports'] });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      await api.createReport();
      invalidate('reports');
    } catch (err) {
      setError(displayMessage(err, 'Impossible de générer le rapport.'));
    } finally {
      setCreating(false);
    }
  };

  const reports = [...(query.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen
      title="Rapports de valorisation"
      subtitle="Succession, assurance, patrimoine : cotes issues des ventes conclues"
      left={
        <TouchableOpacity onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10}>
          <Feather name="chevron-left" size={26} color={colors.text.primary} />
        </TouchableOpacity>
      }
      refreshing={query.refreshing}
      onRefresh={() => void query.refresh()}
    >
      <Button title="Générer un rapport de ma cave" variant="wine" fullWidth loading={creating} onPress={create} testID="report-create" />
      <InfoNotice message="Chaque ligne reprend la cote de marché de la bouteille (ventes comparables). Au-delà du seuil d'expertise, un expert certifie le rapport." />
      {error ? <ErrorNotice title="Rapport non généré" message={error} /> : null}
      {query.loading && !query.data ? <LoadingView /> : null}
      {query.error ? <ErrorNotice message={query.error} onRetry={() => void query.refresh()} /> : null}
      {query.data && reports.length === 0 ? <Text style={styles.caption}>Aucun rapport pour l&apos;instant.</Text> : null}
      {reports.map((report) => (
        <ReportCard key={report.id} report={report} />
      ))}
    </Screen>
  );
}

export default ReportsScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  name: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.body, color: colors.text.primary },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, lineHeight: 17, marginTop: spacing.xxs },
  share: { alignSelf: 'flex-start', marginTop: spacing.sm },
  line: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border.subtle, marginTop: spacing.xs },
  lineName: { fontFamily: typography.families.body, fontSize: typography.sizes.bodyXs, color: colors.text.secondary },
  lineValue: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodyXs, color: colors.text.primary },
});
