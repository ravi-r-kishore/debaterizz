const c = (name) => `var(--${name})`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: c('brand'),
        'on-brand': c('on-brand'),
        prop: c('prop'),
        opp: c('opp'),
        success: c('success'),
        warning: c('warning'),
        danger: c('danger'),
        xp: c('xp'),
        'on-solid': c('on-solid'),
        'on-amber': c('on-amber'),
        bg: c('bg'),
        surface: c('surface'),
        'surface-2': c('surface-2'),
        border: c('border'),
        text: c('text'),
        muted: c('text-muted'),
      },
      fontFamily: { sans: [c('font-sans')] },
      borderRadius: { input: c('radius-input'), card: c('radius-card'), panel: c('radius-panel') },
      boxShadow: { card: c('shadow-card'), modal: c('shadow-modal') },
      spacing: { 18: '4.5rem' },
      maxWidth: { page: '1120px', reading: '720px' },
    },
  },
  plugins: [],
};
