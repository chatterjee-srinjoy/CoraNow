/**
 * Cora Design System
 *
 * Apple Health + Oura Ring inspired. Premium, clinical-yet-warm aesthetic.
 * Designed for women managing PCOS — every element should feel calm, trustworthy, and empowering.
 */

export const COLORS = {
  // Primary palette
  plum: '#6B4F6D',
  dustyRose: '#D8A7B1',
  lavenderMist: '#E9E4F0',
  background: '#F7F7FA',
  coolGray: '#A8A8B3',
  graphite: '#1E1E24',

  // Accent
  softBlue: '#AFCBFF',
  mint: '#A8E6CF',
  mintDark: '#5CB89A',

  // Semantic
  elevated: '#D8636F',
  warning: '#E8A87C',
  success: '#5CB89A',
  info: '#8FA7D6',

  // Surfaces
  cardBg: '#FFFFFF',
  cardBorder: '#E9E4F0',
  divider: '#EDEDF2',

  // Text
  textPrimary: '#1E1E24',
  textSecondary: '#A8A8B3',
  textMuted: '#C5C5CC',
  textOnDark: '#FFFFFF',
  textOnPlum: '#F7F7FA',
  textAccent: '#6B4F6D',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
};

export const RADII = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
  circle: 999,
};

export const TYPOGRAPHY = {
  // Large display numbers (cortisol values)
  displayLarge: {
    fontSize: 56,
    fontWeight: '200',
    letterSpacing: -2,
    color: COLORS.graphite,
  },
  displayMedium: {
    fontSize: 42,
    fontWeight: '300',
    letterSpacing: -1.5,
    color: COLORS.graphite,
  },
  // Headers
  h1: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: COLORS.graphite,
  },
  h2: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
    color: COLORS.graphite,
  },
  h3: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.graphite,
  },
  // Body
  body: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
    color: COLORS.graphite,
  },
  bodySmall: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    color: COLORS.coolGray,
  },
  // Labels
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: COLORS.coolGray,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.coolGray,
  },
};

export const SHADOWS = {
  card: {
    shadowColor: '#6B4F6D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  cardLifted: {
    shadowColor: '#6B4F6D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 24,
    elevation: 6,
  },
  subtle: {
    shadowColor: '#1E1E24',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
};

export const CARD = {
  backgroundColor: COLORS.cardBg,
  borderRadius: RADII.xl,
  borderWidth: 1,
  borderColor: COLORS.cardBorder,
  padding: SPACING.xxl,
  ...SHADOWS.card,
};
