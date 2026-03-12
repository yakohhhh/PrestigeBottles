import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { KPICard } from '../../components/ui/KPICard';
import { Button } from '../../components/ui/Button';
import { SectionHeader, Divider } from '../../components/ui/Layout';
import { useAppStore } from '../../store';
import { formatCurrency, formatDateShort } from '../../utils/format';
import { NotaireClient } from '../../types';

function getClientStatusConfig(status: NotaireClient['status']) {
  switch (status) {
    case 'actif': return { label: 'Actif', variant: 'success' as const };
    case 'en_attente': return { label: 'En attente', variant: 'gold' as const };
    case 'archive': return { label: 'Archive', variant: 'neutral' as const };
  }
}

function ClientRow({ client, onPress }: { client: NotaireClient; onPress: () => void }) {
  const statusConfig = getClientStatusConfig(client.status);

  return (
    <TouchableOpacity style={styles.clientRow} activeOpacity={0.6} onPress={onPress}>
      <View style={styles.clientAvatarContainer}>
        <Text style={styles.clientAvatarText}>
          {client.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
        </Text>
      </View>
      <View style={styles.clientInfo}>
        <Text style={styles.clientName} numberOfLines={1}>{client.name}</Text>
        <Text style={styles.clientMeta}>
          {client.bottleCount} bouteilles -- Dernier rapport : {formatDateShort(client.lastReport)}
        </Text>
      </View>
      <View style={styles.clientRight}>
        <Badge label={statusConfig.label} variant={statusConfig.variant} />
        <Text style={styles.clientValue}>{formatCurrency(client.totalValue)}</Text>
      </View>
    </TouchableOpacity>
  );
}

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function NotaireScreen(_props: NavProps) {
  const clients = useAppStore((s) => s.notaireClients);
  const isNotaireMode = useAppStore((s) => s.isNotaireMode);
  const setNotaireMode = useAppStore((s) => s.setNotaireMode);

  const activeClients = clients.filter((c) => c.status === 'actif');
  const totalPortfolioValue = clients.reduce((sum, c) => sum + c.totalValue, 0);
  const totalBottles = clients.reduce((sum, c) => sum + c.bottleCount, 0);

  if (!isNotaireMode) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.activateContainer}>
          <View style={styles.activateIconContainer}>
            <Feather name="briefcase" size={32} color={colors.wine[700]} />
          </View>
          <Text style={styles.activateTitle}>Mode B2B Notaire</Text>
          <Text style={styles.activateDescription}>
            Gerez les patrimoines vinicoles de vos clients depuis une interface dediee.
            Generez des rapports certifies, suivez les valorisations et facilitez les operations de succession.
          </Text>
          <View style={styles.activateFeatures}>
            {[
              'Gestion multi-clients',
              'Rapports de succession certifies',
              'Tableau de bord consolide',
              'Historique de valorisation complet',
            ].map((feature) => (
              <View key={feature} style={styles.activateFeatureRow}>
                <Feather name="check-circle" size={14} color={colors.olive[500]} />
                <Text style={styles.activateFeatureText}>{feature}</Text>
              </View>
            ))}
          </View>
          <Button
            title="Activer le mode Notaire"
            variant="wine"
            size="lg"
            fullWidth
            onPress={() => setNotaireMode(true)}
            icon={<Feather name="briefcase" size={18} color={colors.white} />}
          />
          <Text style={styles.activateNote}>
            Necessite un abonnement Professional (89 EUR/mois)
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.title}>Espace Notaire</Text>
              <Text style={styles.subtitle}>Gestion patrimoniale de vos clients</Text>
            </View>
            <Badge label="B2B" variant="wine" />
          </View>
        </View>

        {/* KPIs */}
        <View style={styles.kpiRow}>
          <KPICard
            label="Clients"
            value={clients.length.toString()}
            icon="users"
            accentColor={colors.wine[700]}
            subtitle={`${activeClients.length} actifs`}
          />
          <KPICard
            label="AUM total"
            value={formatCurrency(totalPortfolioValue)}
            icon="trending-up"
            accentColor={colors.gold[600]}
          />
        </View>

        <View style={styles.kpiRow}>
          <KPICard
            label="Bouteilles"
            value={totalBottles.toString()}
            icon="package"
            accentColor={colors.olive[500]}
          />
          <KPICard
            label="Rapports"
            value="12"
            icon="file-text"
            accentColor={colors.status.info}
            subtitle="ce trimestre"
          />
        </View>

        {/* Client list */}
        <SectionHeader
          title="Clients"
          right={
            <TouchableOpacity style={styles.addButton} activeOpacity={0.7}>
              <Feather name="plus" size={16} color={colors.wine[700]} />
              <Text style={styles.addButtonText}>Ajouter</Text>
            </TouchableOpacity>
          }
          style={styles.sectionHeader}
        />

        <Card style={styles.clientsCard}>
          {clients.map((client, index) => (
            <React.Fragment key={client.id}>
              <ClientRow client={client} onPress={() => {}} />
              {index < clients.length - 1 && <Divider />}
            </React.Fragment>
          ))}
        </Card>

        {/* Actions rapides */}
        <SectionHeader
          title="Actions rapides"
          style={styles.sectionHeader}
        />

        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.7}>
            <Feather name="file-text" size={20} color={colors.wine[700]} />
            <Text style={styles.quickActionLabel}>Rapport de succession</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.7}>
            <Feather name="bar-chart-2" size={20} color={colors.gold[600]} />
            <Text style={styles.quickActionLabel}>Bilan consolide</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.7}>
            <Feather name="download" size={20} color={colors.olive[500]} />
            <Text style={styles.quickActionLabel}>Export donnees</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default NotaireScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
  // Activate mode
  activateContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    gap: spacing.base,
    alignItems: 'center',
  },
  activateIconContainer: {
    width: 72,
    height: 72,
    borderRadius: radius.xl,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  activateTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
    textAlign: 'center',
  },
  activateDescription: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    textAlign: 'center',
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
  },
  activateFeatures: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  activateFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activateFeatureText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  activateNote: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.disabled,
    textAlign: 'center',
  },
  // Dashboard
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.wine[50],
  },
  addButtonText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.wine[700],
  },
  clientsCard: {
    marginHorizontal: spacing.lg,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  clientAvatarContainer: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.charcoal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clientAvatarText: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.bodySm,
    color: colors.white,
  },
  clientInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  clientName: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  clientMeta: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  clientRight: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  clientValue: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  quickActions: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  quickActionCard: {
    flex: 1,
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.base,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  quickActionLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    color: colors.text.secondary,
    textAlign: 'center',
  },
});
