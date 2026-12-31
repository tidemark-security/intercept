// Use the same stock surfaces before sign-in and in the theme editor.
function stockSurfaces({ addBase }) {
  const { groups } = require("./src/theme/palette.json");
  const neutrals = groups.find(group => group.id === "neutral").tokens;
  const accents = groups.find(group => group.id === "roles").tokens.filter(({ id }) =>
    ["accent-1-primary", "accent-1-primary-blush", "accent-2-primary-blush"].includes(id));
  function colours(tokens, mode) {
    const variables = {};
    for (const token of tokens) {
      const hex = token.stock?.[mode] ?? token[mode];
      variables[`--color-${token.id}`] = hex.slice(1, 7).match(/../g).map(channel => parseInt(channel, 16)).join(" ");
      if (hex.length === 9) variables[`--alpha-${token.id}`] = String(parseInt(hex.slice(7), 16) / 255);
    }
    return variables;
  }
  const surfaces = {
    ...colours([...neutrals, ...accents], "light"),
    "--color-default-background": "var(--color-neutral-100)",
    "--color-neutral-border": "var(--color-neutral-300)",
    "--color-brand-secondary": "var(--color-neutral-50)",
    "--color-brand-secondary-blush": "var(--color-neutral-50)",
  };
  addBase({
    "html:root": colours(accents, "dark"),
    'html:root[data-theme="light"]': surfaces,
    "@media (prefers-color-scheme: light)": { "html:root:not([data-theme])": surfaces },
  });
}

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./src/ui/**/*.{tsx,ts,js,jsx}",
    "./node_modules/@tidemark-security/ux/dist/index.js",
  ],
  theme: {
    extend: {
      animation: {
        'slide-in-right': 'slideInRight 0.25s ease-out forwards',
      },
      keyframes: {
        slideInRight: {
          '0%': { clipPath: 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)', opacity: '0.3' },
          '100%': { clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', opacity: '1' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
    stockSurfaces,
  ],
  presets: [require("./src/config/tailwind.config.js")]
};
