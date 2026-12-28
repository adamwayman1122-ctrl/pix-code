export default {
  content: ['./src/renderer/**/*.{html,tsx,ts}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel2)', line: 'var(--line)',
        fg: 'var(--fg)', mute: 'var(--mute)', accent: 'var(--accent)', accent2: 'var(--accent2)'
      },
      fontFamily: { mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'] }
    }
  },
  plugins: []
}
