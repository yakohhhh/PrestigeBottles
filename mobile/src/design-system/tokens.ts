/**
 * Design tokens for Prestige Bottles mobile application.
 * Aligned with the web platform's visual identity.
 *
 * Palette: bordeaux profond, or patrimonial, neutres institutionnels.
 * Niveau d'exigence: application bancaire privee.
 */

export const colors = {
  // -- Brand Primary --
  wine: {
    900: '#3D1A1F',
    800: '#5A1F2A',
    700: '#722F37',
    600: '#8B3A44',
    500: '#A44B56',
    400: '#BD6B74',
    300: '#D4949B',
    200: '#E8BFC3',
    100: '#F5E0E2',
    50: '#FBF0F1',
  },

  // -- Brand Secondary --
  gold: {
    900: '#5C4A1E',
    800: '#7A6328',
    700: '#A6873A',
    600: '#B8963E',
    500: '#C9A84F',
    400: '#D4B96E',
    300: '#E0CB90',
    200: '#ECDDb5',
    100: '#F5EEDA',
    50: '#FAF6EC',
  },

  // -- Accent --
  olive: {
    700: '#4A5333',
    600: '#5D6940',
    500: '#6F7D4E',
    400: '#8B9A6B',
    300: '#A8B48A',
    200: '#C5CEAE',
    100: '#E1E6D5',
    50: '#F0F3EB',
  },

  // -- Neutrals --
  charcoal: '#1C1917',
  slate: {
    900: '#292524',
    800: '#44403C',
    700: '#57534E',
    600: '#78716C',
    500: '#A8A29E',
    400: '#D6D3D1',
    300: '#E7E5E3',
    200: '#F0EEEC',
    100: '#F5F5F3',
    50: '#FAFAF7',
  },

  // -- Surfaces --
  surface: {
    primary: '#FFFFFF',
    secondary: '#FAFAF7',
    tertiary: '#F5F5F3',
    elevated: '#FFFFFF',
  },

  // -- Borders --
  border: {
    default: '#E8E2D9',
    subtle: '#F0EEEC',
    strong: '#D6D3D1',
    wine: '#722F3720',
  },

  // -- Status --
  status: {
    sell: '#B23A48',
    sellLight: '#B23A4815',
    stable: '#9CA3AF',
    stableLight: '#9CA3AF15',
    buy: '#2D8B56',
    buyLight: '#2D8B5615',
    amber: '#D4A373',
    amberLight: '#D4A37315',
    info: '#3B82F6',
    infoLight: '#3B82F615',
  },

  // -- Semantic --
  text: {
    primary: '#1C1917',
    secondary: '#57534E',
    tertiary: '#78716C',
    disabled: '#A8A29E',
    inverse: '#FFFFFF',
    wine: '#722F37',
    gold: '#A6873A',
  },

  // -- Fixed --
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export const typography = {
  families: {
    display: 'Inter_700Bold',
    heading: 'Inter_600SemiBold',
    body: 'Inter_400Regular',
    bodyMedium: 'Inter_500Medium',
    mono: 'SpaceMono_400Regular',
  },

  sizes: {
    // Display
    d1: 34,
    d2: 28,

    // Headings
    h1: 24,
    h2: 20,
    h3: 18,
    h4: 16,

    // Body
    bodyLg: 16,
    body: 15,
    bodySm: 14,
    bodyXs: 13,

    // Caption & Labels
    caption: 12,
    label: 11,
    micro: 10,
  },

  lineHeights: {
    tight: 1.2,
    normal: 1.45,
    relaxed: 1.6,
  },

  letterSpacing: {
    tight: -0.5,
    normal: 0,
    wide: 0.3,
    wider: 0.6,
    widest: 1.2,
  },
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
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  full: 999,
} as const;

export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  xs: {
    shadowColor: '#1C191708',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: '#1C191710',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#1C191712',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#1C191715',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 8,
  },
  xl: {
    shadowColor: '#1C191718',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 12,
  },
} as const;

export const animation = {
  duration: {
    fast: 150,
    normal: 250,
    slow: 400,
  },
  easing: {
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
  },
} as const;

export const layout = {
  screenPaddingH: spacing.lg,
  cardPaddingH: spacing.base,
  cardPaddingV: spacing.base,
  sectionGap: spacing.xl,
  listItemGap: spacing.md,
  maxContentWidth: 600,
} as const;
