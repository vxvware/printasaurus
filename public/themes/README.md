# Style previews

Ten alternative looks for Printasaurus, published at `/1/` … `/10/` so they can be compared side by side.
The real site at `/` loads none of these files.

| Path | Style | Typefaces |
| --- | --- | --- |
| `/1/` | Blueprint | Architects Daughter, IBM Plex Mono |
| `/2/` | Broadsheet | Playfair Display, Source Serif 4, UnifrakturCook |
| `/3/` | Swiss | Archivo |
| `/4/` | Terminal | VT323, JetBrains Mono |
| `/5/` | Riso zine | Bricolage Grotesque, Space Grotesk |
| `/6/` | Midnight library | Cormorant Garamond, Inter |
| `/7/` | Bubblegum | Fredoka, Nunito Sans |
| `/8/` | Desktop 95 | Pixelify Sans, system sans |
| `/9/` | Field notes | Caveat, Courier Prime |
| `/10/` | Clean studio | Inter |

## How it works

The `themePreviews` plugin in `vite.config.ts` copies the built `index.html` to `dist/<n>/index.html`,
adding `base.css`, `<n>.css`, and a small switcher for stepping between styles.
The app's own code and stylesheets are unchanged.

`base.css` re-points the app's hard-coded colours, shadows, corners and tilts at custom properties.
Each numbered file sets those properties and adds a few rules of its own.

To adopt a style, move its values into `src/styles.css` and delete this folder and the plugin.

## Fonts

The files in `fonts/` are the Latin subsets from the Fontsource 5.3 npm packages, downloaded on November 30, 2026.
All use the SIL Open Font License 1.1; each family's licence is beside its font files as `<family>-OFL.txt`.
They are served from `/themes/fonts/`, so the previews contact no third party.
