import typography from '@tailwindcss/typography';

export default {
  content: [
    './src/**/*.{html,js}',
    './assets/js/**/*.js',
    './scripts/build-pages.js'
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          primary: 'var(--surface-primary)',
          secondary: 'var(--surface-secondary)',
          elevated: 'var(--surface-secondary)',
          deep: 'var(--surface-deep)'
        },
        ink: {
          primary: 'var(--ink-primary)',
          secondary: 'var(--ink-secondary)',
          muted: 'var(--ink-muted)'
        },
        hairline: 'var(--border-hairline)',
        accent: {
          DEFAULT: 'var(--accent-terracotta)',
          hover: 'var(--accent-terracotta-hover)'
        },
        season: 'var(--season-accent)',
        ochre: 'var(--accent-ochre)',
        impact: {
          bg: 'var(--band-impact-bg)',
          ink: 'var(--band-impact-ink)',
          secondary: 'var(--band-impact-secondary)',
          muted: 'var(--band-impact-muted)',
          hairline: 'var(--band-impact-border)',
          accent: 'var(--band-impact-accent)'
        },
        closing: {
          bg: 'var(--band-closing-bg)',
          surface: 'var(--band-closing-surface)',
          ink: 'var(--band-closing-ink)',
          secondary: 'var(--band-closing-secondary)',
          muted: 'var(--band-closing-muted)',
          hairline: 'var(--band-closing-border)',
          accent: 'var(--band-closing-accent)',
          btn: 'var(--band-closing-btn)',
          'btn-hover': 'var(--band-closing-btn-hover)',
          'btn-ink': 'var(--band-closing-btn-ink)'
        }
      },
      fontFamily: {
        sans: ['Pretendard', '-apple-system', 'BlinkMacSystemFont', 'Apple SD Gothic Neo', 'Segoe UI', 'Roboto', 'sans-serif'],
        editorial: ['Newsreader', 'Georgia', 'Times New Roman', 'serif'],
        serif: ['Newsreader', 'Georgia', 'Times New Roman', 'serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      }
    }
  },

  plugins: [typography]
};
