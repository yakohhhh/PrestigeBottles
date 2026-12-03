import { TextStyle, ViewStyle } from 'react-native';
import { colors, typography, radius } from './tokens';

/**
 * Styles de texte partagés. Chaque écran compose à partir de ces voix plutôt
 * que de redéfinir tailles et polices.
 */
export const text = {
  /** Étiquette mono en capitales : sur-titres, en-têtes, unités, dates. */
  label: {
    fontFamily: typography.families.mono,
    fontSize: typography.sizes.label,
    lineHeight: 16,
    letterSpacing: typography.labelSpacing,
    textTransform: 'uppercase',
    color: colors.slate,
  },
  /** Titre d'écran (Fraunces). */
  title: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.title,
    lineHeight: 38,
    letterSpacing: typography.displaySpacing,
    color: colors.ink,
  },
  /** Le chiffre clé de l'écran (Fraunces, un seul par écran). */
  hero: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.hero,
    lineHeight: 58,
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  /** Chiffre secondaire. */
  figure: {
    fontFamily: typography.families.sansMedium,
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  /** Nom d'une ligne de liste (Fraunces). */
  rowTitle: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.row,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  /** Titre de section ou de carte. */
  cardTitle: {
    fontFamily: typography.families.sansSemibold,
    fontSize: typography.sizes.cardTitle,
    lineHeight: 20,
    color: colors.ink,
  },
  body: {
    fontFamily: typography.families.sans,
    fontSize: typography.sizes.body,
    lineHeight: 21,
    color: colors.ink,
  },
  bodyMuted: {
    fontFamily: typography.families.sans,
    fontSize: typography.sizes.body,
    lineHeight: 21,
    color: colors.slate,
  },
  /** Nombre dans une colonne : chiffres tabulaires, aligné à droite. */
  number: {
    fontFamily: typography.families.sansMedium,
    fontSize: typography.sizes.cardTitle,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    color: colors.ink,
  },
} satisfies Record<string, TextStyle>;

/** Carte : papier clair, filet 1 px, pas d'ombre. */
export const hairlineCard: ViewStyle = {
  backgroundColor: colors.paperHi,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: radius.md,
};

/** Couleur d'une variation : favorable, vendre, stable. */
export function trendColor(value: number): string {
  if (value > 0) return colors.status.good;
  if (value < 0) return colors.status.sell;
  return colors.status.stable;
}
