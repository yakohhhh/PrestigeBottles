/**
 * Jetons de design de l'application mobile Prestige Bottles.
 * Traduction React Native de DIRECTION.md (racine du dépôt) : une bouteille
 * dans le noir d'une cave, du papier pour la lire.
 *
 * Un seul accent (`wine`). L'or ne sert qu'aux filets et au texte sur fond
 * sombre ; sur papier, utiliser `goldInk`.
 */

export const colors = {
  // -- Cave (fonds sombres) --
  night: '#100c0b',
  oxblood: '#2b0e13',

  // -- Papier (fonds clairs) --
  paper: '#f4efe6',
  paperHi: '#fbf8f2',
  paperDeep: '#eae2d3',

  // -- Texte --
  ink: '#17120f',
  slate: '#6b6257',

  // -- Filets --
  line: '#e0d8c8',
  /** Filet sur fond sombre. */
  lineDark: 'rgba(244, 239, 230, 0.14)',

  // -- Accent unique --
  wine: '#7a1e2c',
  winePressed: '#5e1521',

  // -- Or : filets et texte sur fond sombre seulement --
  gold: '#c2a056',
  goldInk: '#7a5f1e',

  // -- Texte sur fond sombre --
  onDark: '#f4efe6',
  onDarkMuted: 'rgba(244, 239, 230, 0.62)',

  // -- États --
  status: {
    sell: '#a8323f',
    stable: '#8c8478',
    amber: '#b9803a',
    good: '#2f6b4a',
  },

  transparent: 'transparent',
} as const;

/** Couleur à `alpha` d'opacité : `tint(colors.status.good)` = fond d'une pastille. */
export function tint(hex: string, alpha = 0.1): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Trois voix : Fraunces (titres, chiffre clé), Geist (interface), Geist Mono (étiquettes). */
export const typography = {
  families: {
    display: 'Fraunces_400Regular',
    displayItalic: 'Fraunces_400Regular_Italic',
    sans: 'Geist_400Regular',
    sansMedium: 'Geist_500Medium',
    sansSemibold: 'Geist_600SemiBold',
    mono: 'GeistMono_400Regular',
    monoMedium: 'GeistMono_500Medium',
  },

  sizes: {
    /** Chiffre clé d'un écran. */
    hero: 52,
    /** Titre d'écran. */
    title: 32,
    /** Chiffre secondaire, titre de feuille. */
    figure: 24,
    /** Nom d'une ligne (bouteille, client). */
    row: 17,
    cardTitle: 15,
    body: 14,
    small: 13,
    label: 11,
  },

  /** Interlettrage des étiquettes mono (≈ 0.12em à 11 px). */
  labelSpacing: 1.3,
  /** Interlettrage serré des titres Fraunces. */
  displaySpacing: -0.6,
} as const;

export const spacing = {
  /** 2px */ xxs: 2,
  /** 4px */ xs: 4,
  /** 8px */ sm: 8,
  /** 12px */ md: 12,
  /** 16px */ base: 16,
  /** 20px */ lg: 20,
  /** 24px */ xl: 24,
  /** 32px */ xxl: 32,
  /** 40px */ xxxl: 40,
  /** 48px */ huge: 48,
  /** 64px */ massive: 64,
} as const;

export const radius = {
  none: 0,
  /** Boutons, champs, cartes. */
  sm: 6,
  md: 8,
  /** Feuilles. */
  lg: 10,
  /** Pastilles. */
  full: 999,
} as const;

/**
 * Filets plutôt qu'ombres : une seule ombre portée, réservée aux couches
 * flottantes (feuille de résultat, fenêtre modale).
 */
export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  floating: {
    shadowColor: '#100c0b',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
} as const;

export const animation = {
  duration: {
    fast: 150,
    normal: 350,
    slow: 700,
  },
} as const;

export const layout = {
  screenPaddingH: spacing.lg,
  sectionGap: spacing.xxl,
  /** Hauteur des boutons principaux. */
  buttonHeight: 48,
  maxContentWidth: 600,
} as const;
