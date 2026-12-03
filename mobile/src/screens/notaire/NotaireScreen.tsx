import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { Screen, ScreenHeader, SectionHeader, LabelLink, NavRow } from '../../components/ui/Layout';
import { KPICard, KPIRow } from '../../components/ui/KPICard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAppStore } from '../../store';
import { formatCurrency, formatDateShort, formatNumber } from '../../utils/format';
import { NotaireClient } from '../../types';

const CLIENT_STATUS: Record<NotaireClient['status'], { label: string; variant: 'success' | 'info' | 'neutral' }> = {
  actif: { label: 'Actif', variant: 'success' },
  en_attente: { label: 'En attente', variant: 'info' },
  archive: { label: 'Archivé', variant: 'neutral' },
};

const ACTIVATE_FEATURES: { icon: keyof typeof Feather.glyphMap; label: string }[] = [
  { icon: 'users', label: 'Plusieurs clients' },
  { icon: 'file-text', label: 'Rapports de succession' },
  { icon: 'bar-chart-2', label: 'Bilan consolidé' },
  { icon: 'clock', label: 'Historique de valorisation' },
];

function ClientRow({ client, first, onPress }: { client: NotaireClient; first: boolean; onPress: () => void }) {
  const status = CLIENT_STATUS[client.status];

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.clientRow, !first && styles.rowBorder, pressed && styles.pressed]}
    >
      <View style={styles.clientInfo}>
        <Text style={text.rowTitle} numberOfLines={1}>
          {client.name}
        </Text>
        <Text style={text.label} numberOfLines={1}>
          {client.bottleCount} bout. · {formatDateShort(client.lastReport)}
        </Text>
      </View>
      <View style={styles.clientRight}>
        <Text style={text.number}>{formatCurrency(client.totalValue)}</Text>
        <Badge label={status.label} variant={status.variant} style={styles.alignEnd} />
      </View>
    </Pressable>
  );
}

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function NotaireScreen({ navigation }: NavProps) {
  const clients = useAppStore((s) => s.notaireClients);
  const isNotaireMode = useAppStore((s) => s.isNotaireMode);
  const setNotaireMode = useAppStore((s) => s.setNotaireMode);

  const activeClients = clients.filter((c) => c.status === 'actif');
  const totalPortfolioValue = clients.reduce((sum, c) => sum + c.totalValue, 0);
  const totalBottles = clients.reduce((sum, c) => sum + c.bottleCount, 0);

  if (!isNotaireMode) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            eyebrow="B2B"
            title="Espace notaire"
            onBack={() => navigation.goBack()}
            style={styles.header}
          />
          <Text style={styles.lead}>Les caves de vos clients, au même endroit.</Text>

          <View style={styles.block}>
            {ACTIVATE_FEATURES.map((feature, index) => (
              <View key={feature.label} style={[styles.featureRow, index > 0 && styles.rowBorder]}>
                <Feather name={feature.icon} size={16} color={colors.wine} />
                <Text style={styles.featureLabel}>{feature.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.activate}>
            <Button title="Activer l’espace notaire" variant="wine" fullWidth onPress={() => setNotaireMode(true)} />
            <Text style={[text.label, styles.centered]}>Offre Professional · 89 € / mois</Text>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          eyebrow="B2B · Exemple illustratif"
          title="Espace notaire"
          onBack={() => navigation.goBack()}
          style={styles.header}
        />

        <View style={styles.figureBlock}>
          <Text style={text.label}>Encours total</Text>
          <Text style={text.hero} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(totalPortfolioValue)}
          </Text>
        </View>

        <KPIRow style={styles.kpis}>
          <KPICard label="Clients" value={clients.length.toString()} />
          <KPICard label="Actifs" value={activeClients.length.toString()} />
          <KPICard label="Bouteilles" value={formatNumber(totalBottles)} />
        </KPIRow>

        <View style={styles.block}>
          <SectionHeader
            title="Clients"
            subtitle="Bouteilles · dernier rapport"
            right={<LabelLink label="Ajouter" onPress={() => {}} />}
          />
          {clients.map((client, index) => (
            <ClientRow key={client.id} client={client} first={index === 0} onPress={() => {}} />
          ))}
        </View>

        <View style={styles.block}>
          <SectionHeader title="Documents" />
          <NavRow first icon="file-text" label="Rapport de succession" />
          <NavRow icon="bar-chart-2" label="Bilan consolidé" />
          <NavRow icon="download" label="Export des données" />
        </View>
      </ScrollView>
    </Screen>
  );
}

export default NotaireScreen;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.huge,
  },
  header: {
    paddingHorizontal: 0,
  },
  lead: {
    ...text.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.slate,
  },
  block: {
    marginTop: spacing.xxl,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  pressed: {
    backgroundColor: colors.paperDeep,
  },

  // Activation
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
  },
  featureLabel: {
    ...text.body,
    fontSize: 15,
  },
  activate: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
  centered: {
    textAlign: 'center',
  },

  // Tableau de bord
  figureBlock: {
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  kpis: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
    paddingVertical: spacing.md,
  },
  clientInfo: {
    flex: 1,
    gap: 3,
  },
  alignEnd: {
    alignSelf: 'flex-end',
  },
  clientRight: {
    alignItems: 'flex-end',
    gap: spacing.xs + 2,
  },
});
