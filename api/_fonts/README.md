Fonts used by `api/og.js` to render per-share preview images. Satori (inside
`@vercel/og`) can't read woff2 or variable fonts, so these are the static
`.woff` latin + latin-ext subsets copied from version 5 of the Fontsource
packages (version 6 ships woff2 only, so refresh them from 5.x):

- Barlow Condensed 500 (`@fontsource/barlow-condensed`)
- Public Sans 500 and 700 (`@fontsource/public-sans`)

Both are licensed under the SIL Open Font License 1.1.
