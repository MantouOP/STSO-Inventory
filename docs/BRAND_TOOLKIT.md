# STSO Brand Toolkit & Web Design System

The look shared by the student website (`web/`), the committee area and the teachers' APEX app (`apex/stso.css`). The official website (`website/`) uses it too.

> The Google Sites page at `sites.google.com/view/stso-official-website` is an **unpublished draft from 2024**. Do not link to it. The official website uses its facts, and lists the ones that disagree under `?draft`. Do not quote them elsewhere until the committee confirms them.

---

## 1. Identity

- **Name:** Sam Tet Symphony Orchestra (STSO)
- **School:** SMJK Sam Tet, Ipoh
- **Mark:** the gold S-clef crest (`web/assets/stso-mark.png`)
- **Mark in one colour:** a black plate with the crest and STSO cut out of it in white (`web/js/crest.js`, drawn as a shape, so it stays sharp at any size). It is on every case label. Other orchestras have black cases too, so keep the plate large.

---

## 2. Look: the seating plan

The orchestra's seating plan is the signature of both websites. Every instrument is a seat: filled when it is free, a ring when it is out, a ring with a slash when it is in repair. Use it big and once per page, and keep the rest quiet.

- **Colour comes from the crest:** yellow running to orange, on black. Use gold as a whole floor or a solid block, not as thin trimming or gradient text.
- **Light, "house lights on":** white page, gold floor, black seats.
- **Dark, "house lights down":** black page, dark floor, the free seats lit in gold.
- **Font:** Archivo (SIL Open Font License), kept in the repository so no visitor's address goes to a font company. Wide and heavy (`font-stretch: 125%`, weight 800 to 900) for headings and numbers, normal width for reading.
- **Numbers are the pictures:** an instrument is shown by its big case number on a gold block, the same as on its printed label.
- **Words:** short, active sentences in sentence case. Say "Free to borrow", not "Available".
- **Motion** answers what the person does. Nothing moves on its own for more than a few seconds, and all of it stops under `prefers-reduced-motion`. The curtain, spotlight and gold dust stay off unless turned on under **Display → Effects**.
- **Sizes for non-technical users:** 18px body text (21px with **Larger Text**), 56px tap targets, one question per screen in forms.

### Core tokens (`web/css/tokens.css`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#000` | `#fff` | Page background |
| `--ink` | `#fff` | `#000` | Body text (≥ 7:1) |
| `--gold` | `#ffc629` | `#ffc629` | Buttons, blocks, the current page |
| `--gold-hi`, `--gold-lo` | `#ffdc52`, `#f7941d` | same | The two ends of the crest, for floors |
| `--on-gold` | `#000` | `#000` | Text on gold |
| `--floor-a`, `--floor-b` | dark gold | yellow to orange | The stage floor |
| `--seat` | gold | black | Seats and chart marks |

Gold is too pale for text on white, so links are black with a gold underline. Status colours (`--free`, `--wait`, `--go`, `--late`, `--fix`, `--done`) are always paired with words, never colour alone. Charts use one colour (`--seat`); red is only for overdue.

### Official website (`website/`)

The same look, with the stage as the whole page. Each past concert lights the Concerts page in its own two colours (`lights` in `website/js/shows.js`), and those pages may use the concert's own background. The map to the hall is a night view in the same yellow and orange, with the school lit like a stage. Everywhere else, keep to black, white and the crest's yellow to orange. Chinese uses the phone's or computer's own font.

### Teachers' app (`apex/stso.css`)

Royal blue (`#2563eb`) is the floor behind the title and the four task tabs, and the colour of main actions. The open tab takes the colour of the page, so it runs into its list. Dark mode uses navy. Same font as the websites. Its variables are prefixed `--stso-` and feed the Universal Theme `--ut-*` / `--a-*` variables.

The second sign-in step is a concert ticket on the blue floor. Its stub comes off when the code is right. That window is the only place with a ticket: everything after it is plain.

### Emails (`sql/26_emails.sql`)

An email opens with the case label of the instrument: its name and its big number on gold, with the seats of the orchestra behind it, seen from above. Red when it is late, grey when a request was turned down, dark when it is back. Two instruments get a block each. The emails about passwords show eight dots instead, like a password that is being typed. Above it the crest on black, below it a headline, a few sentences, and one gold button.

Mail programs know few of the things a browser can do. So: one column of 600 px, colours that hold up when a program turns them round for the dark, a common font, and nothing important in a picture. See [EMAILS.md](EMAILS.md).

---

## 3. Assets (`web/assets/`)

- `stso-mark.png` (`192×192`): gold S-clef crest for the header and hero.
- `favicon.png` (`64×64`): browser icon.
- `stso-crest-mono.png` (`128×232`): monochrome crest for print.
- `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`: the crest on black, for phones that install the site.
- `fonts/archivo.woff2` (90 KB) and its licence. `website/assets/` and the APEX static files hold copies.
- `mail/`: the crest and the seating plan in three colours, for the emails. The only pictures that a mail program may fetch, so keep them small and keep everything else out of that folder.
- `web/sam-tet.webp` (`819×244`): SMJK Sam Tet building, used behind the teachers' dashboard banner.

`website/assets/photos/` holds the photos and posters of the official website. The players' faces are blurred, because this repository is public. Real photos lift both sites the most: add more once the school and the parents agree.
