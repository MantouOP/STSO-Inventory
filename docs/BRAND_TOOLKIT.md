# STSO Brand Toolkit & Web Design System

Brand reference harvested from the official Sam Tet Symphony Orchestra website (`https://sites.google.com/view/stso-official-website/home`) and official club letterhead, paired with our accessible web UI tokens.

---

## 1. Official Organization Identity

- **English Name:** Sam Tet Symphony Orchestra (STSO) / Sam Tet N.T.S. School Symphony Orchestra
- **Bahasa Melayu Name:** Orkestra Simfoni SMJK Sam Tet, Ipoh
- **Chinese Name:** 怡保三德国民型中学交响乐团
- **School & Hall:** SMJK Sam Tet, Ipoh (Bro. John Moh Hall)
- **Address:** 5, Jalan Gereja, 30300 Ipoh, Perak Darul Ridzuan, Malaysia
- **Founded:** 2006 (heritage from 2004 Sam Tet Sixth Form Symphonic Band & 2005 Violin Club; full orchestra since Aug 2014)
- **Tagline / Hashtag:** `#STSOFOREVER`
- **Track Record:** 10 major annual concerts (>1,000 attendees each); 61 Gold, 50 Silver, 44 Bronze awards (2011–2023)
- **Official Links & Contact:**
  - Website: https://sites.google.com/view/stso-official-website/home
  - Instagram: `@samtet_symphony` (https://www.instagram.com/samtet_symphony/)
  - Facebook: `SamTetSymphonyOrchestra` (https://www.facebook.com/SamTetSymphonyOrchestra/)
  - YouTube: `@SamTetSymphonyOrchestra` (https://www.youtube.com/@SamTetSymphonyOrchestra)
  - Email: `samtetsymphonyorchestra@gmail.com`

---

## 2. Official STSO Palette & Accessible Web Adaptation

### Harvested Official Brand Colors
| Role | Hex | Usage on Official Google Site |
|---|---|---|
| **Primary Gold / Amber** | `#FDC902` | Accent sections & active nav underline |
| **Display Gold** | `#F1C232` | Hero title lettering |
| **Concert Black / Charcoal** | `#000000` / `#212121` | Navbar, dark banners, primary body ink |
| **Warm Ivory / Cream** | `#FFFCEF` / `#F1EEE4` | Soft cream cards & warm section dividers |

### Accessible Apple Daylight Web Tokens (`web/app.css`)
| Token | Value | Role & Contrast Rationale |
|---|---|---|
| `--ground` | `#f5f5f7` | Soft daylight canvas (reduces glare for senior teachers) |
| `--surface` | `#ffffff` | Crisp elevated bento cards & tables |
| `--ink` | `#1d1d1f` | Primary typography (`16.7:1` on white) |
| `--accent` | `#0055d4` | Royal Sapphire primary interactive accent (`7.1:1` WCAG AAA contrast on white) |
| `--gold` / `--gold-bright` | `#d49b00` / `#fdc902` | STSO heritage gold trim, step badges, waiting indicators, obsidian footer glow |
| `--free` / `--collect` / `--overdue` / `--damaged` | Emerald `#0f7b4d` / Indigo `#3730a3` / Red `#c62828` / Amber `#9a4a04` | High-contrast semantic status pills paired with text labels and icons |
| Obsidian Footer | `#121215` | Official STSO black-and-gold heritage block |

---

## 3. Extracted Local Web Assets (`web/assets/`)

- `web/assets/stso-mark.png` (`192×192` RGBA): Gold 3D S-clef emblem on obsidian background for navbar & hero crest pill.
- `web/assets/favicon.png` (`64×64` RGBA): Rounded-square app icon / browser favicon.
- `web/assets/stso-crest-mono.png` (`128×232` transparent RGBA): Monochrome S-clef for official `@media print` loan register headers.
- `web/sam-tet.webp` (`819×244` WebP): SMJK Sam Tet campus building photo for the Home Hero showcase.
