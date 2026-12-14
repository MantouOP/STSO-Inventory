# STSO Brand Toolkit & Web Design System

The look shared by the student website (`web/`), the committee area and the teachers' APEX app (`apex/stso.css`). It is written to be reused by a future official STSO website.

> The Google Sites page at `sites.google.com/view/stso-official-website` is an **unpublished draft**. Do not link to it or quote its facts (founding year, award counts, concert numbers, hashtags, social handles) until the committee confirms them.

---

## 1. Identity

- **Name:** Sam Tet Symphony Orchestra (STSO)
- **School:** SMJK Sam Tet, Ipoh
- **Mark:** the gold S-clef crest (`web/assets/stso-mark.png`)

---

## 2. Look: "concert stage"

- **Dark (default):** stage black, a warm spotlight that follows the pointer, gold-foil headings and a faint drift of gold dust. A short curtain rise plays once per visit.
- **Light ("daylight hall"):** warm ivory and deep gold ink for reading outdoors or printing.
- All motion stops under `prefers-reduced-motion`.
- **Fonts:** Fraunces (display headings), Plus Jakarta Sans (everything else).
- **Sizes for non-technical users:** 18px body text (21px with **Larger Text**), 56px tap targets, one question per screen in forms.

### Core tokens (`web/css/tokens.css`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#0b0908` | `#fbf6ea` | Page background |
| `--ink` | `#f7f0e3` | `#1d1710` | Body text (≥ 7:1) |
| `--muted` | `#c2b59f` | `#55493a` | Secondary text (≥ 4.5:1) |
| `--gold` | `#f5c518` | `#f5c518` | Buttons, highlights |
| `--gold-ink` | `#ffd34d` | `#8a5a00` | Gold used as text |
| `--on-gold` | `#1c1305` | `#1c1305` | Text on gold buttons |
| `--velvet` | `#5c0f1c` | `#5c0f1c` | Curtain |

Status colours (`--free`, `--wait`, `--go`, `--late`, `--fix`, `--done`) are always paired with words, never colour alone.

### Teachers' app (`apex/stso.css`)

Teachers use royal blue (`#2563eb`) for primary actions and a labelled header. The stock dashboard keeps its school photo and four task tiles. Light mode uses cool white surfaces and dark mode uses navy with sky blue highlights. Its variables are prefixed `--stso-` and feed the Universal Theme `--ut-*` / `--a-*` variables.

---

## 3. Assets (`web/assets/`)

- `stso-mark.png` (`192×192`): gold S-clef crest for the header and hero.
- `favicon.png` (`64×64`): browser icon.
- `stso-crest-mono.png` (`128×232`): monochrome crest for print.
- `web/sam-tet.webp` (`819×244`): SMJK Sam Tet building, used behind the teachers' dashboard banner.

Real orchestra and concert photos would lift both sites the most. Add them to `web/assets/` once the committee approves them.
