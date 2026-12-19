---
name: "TasteGuard"
description: "Warm, editorial light-mode design system for TasteGuard, a personalized food-suggestion and allergen-safety mobile app."
---

## Overview

TasteGuard is a personalized, safety-first food discovery mobile app that pairs appetizing editorial minimalism with unmistakable allergen protection. The interface feels like a trusted culinary companion: warm off-white paper surfaces, crisp white cards with delicate warm-stone borders, appetizing terracotta calls to action, and high-clarity emerald and crimson safety signals that never compete with the food photography.

The design system targets a 390px mobile-first viewport with generous whitespace, scannable typographic hierarchy, and zero visual clutter.

## Colors

The palette anchors on a warm off-white canvas (`#FAF9F6`) and pure white cards (`#FFFFFF`) framed by subtle 1px warm-stone borders (`#EAE6DF`). Warm saffron/terracotta (`#E05A2B`) drives primary actions and active states, while crisp emerald green (`#16A34A`) signals verified allergy-safe dishes and soft crimson (`#DC2626`) highlights strict allergen constraints.

- **Canvas & Surfaces:** `#FAF9F6` (`warm-canvas`) for page backgrounds, `#FFFFFF` (`card-surface`) for elevated cards, `#F1F1EE` (`chip-surface`) for inactive pills and slider tracks, and `#EAE6DF` (`warm-border`) for 1px structural borders.
- **Primary Accent:** `#E05A2B` (`terracotta`) for primary CTAs, active tabs, and voice search controls, paired with `#AB3504` (`terracotta-text`) for accessible text links and `#FFEDE8` (`terracotta-tint`) for soft active highlights.
- **Safety & Warnings:** `#16A34A` (`emerald-safe`) for Allergy-Safe shields and active safety pills, `#006E2D` (`emerald-safe-dark`) for high-contrast green labels on `#EAF9EE` (`emerald-safe-tint`) badges. `#DC2626` (`crimson-alert`) for strict allergy borders and warnings, `#BA1A1A` (`crimson-alert-dark`) for warning text on `#FFEDEA` (`crimson-alert-tint`).
- **Ink:** `#1A1C1A` (`ink-primary`) for headlines and dish titles, `#5E5F5D` (`ink-secondary`) for metadata and descriptions, and `#777775` (`ink-muted`) for placeholders and subtle labels.

```yaml
colors:
  warm-canvas: "#FAF9F6"
  card-surface: "#FFFFFF"
  warm-border: "#EAE6DF"
  chip-surface: "#F1F1EE"
  terracotta: "#E05A2B"
  terracotta-text: "#AB3504"
  terracotta-tint: "#FFEDE8"
  emerald-safe: "#16A34A"
  emerald-safe-dark: "#006E2D"
  emerald-safe-tint: "#EAF9EE"
  crimson-alert: "#DC2626"
  crimson-alert-dark: "#BA1A1A"
  crimson-alert-tint: "#FFEDEA"
  amber-warn: "#D97706"
  amber-warn-dark: "#92400E"
  amber-warn-tint: "#FEF3C7"
  ink-primary: "#1A1C1A"
  ink-secondary: "#5E5F5D"
  ink-muted: "#70706E"
  surface-white: "#FFFFFF"
```

## Typography

TasteGuard uses **Plus Jakarta Sans** across both display/headline and body roles for its clean geometric proportions, open counters, and warm contemporary readability on 390px mobile screens. **Source Code Pro** is reserved for tabular metrics where needed. All numeric badges, match percentages, timestamps, and slider values use `tabular-nums`.

```yaml
typography:
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first single-column layout built for a `390px` viewport with `16px` horizontal page padding and a strict `4px` / `8px` spacing rhythm. Cards and major sections are separated by `16px` (`gutter-md`) or `20px` (`gutter-lg`) vertical gaps, while internal card padding uses `16px` (`gutter-md`) and element clusters use `8px` (`gutter-sm`) or `12px` (`gutter-base`). Bottom navigation bars are fixed at the bottom with matching bottom clearance on `<main>` so content never hides behind navigation or sticky CTAs.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-base: 12px
  gutter-md: 16px
  gutter-lg: 20px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

TasteGuard uses **crisp low-contrast outlines** (`1px solid #EAE6DF`) over pure white `#FFFFFF` cards resting on the `#FAF9F6` warm canvas. Avoid heavy drop shadows; reserve subtle diffused shadows only for floating bottom navigation, sticky CTAs, or the hero voice-search card.

## Shapes

Generous, friendly radii reinforce an approachable culinary aesthetic. Major food cards, hero search cards, and safety constraint panels use `20px` (`card`) rounded corners; inner dish thumbnails and nested rows step down to `14px` (`md`) or `12px` (`sm`); filter chips, pills, and primary CTA buttons use full pill radii (`9999px`).

```yaml
rounded:
  xs: 8px
  sm: 12px
  md: 14px
  DEFAULT: 16px
  card: 20px
  sheet: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel light, immediate, and tactile. Filter pills, toggles, and slider thumbs respond within `120ms`, while bottom sheets and drawer transitions decelerate smoothly over `240ms`. Animate only `transform`, `opacity`, and color properties.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, reassuring, and appetizing — concise culinary phrasing paired with crystal-clear allergen safety language.
- **Capitalisation:** Sentence case for greetings, placeholders, and helper copy; Title Case for dish names, navigation tabs, and primary section headers.
- **Numbers & Badges:** Match scores use whole percentages (`94% Taste Match`), prep times use `mins` (`15 mins`), and temperatures use `27°C`.
- **Action Labels:** Specific verb-driven CTAs (`Save & Update My Feed`, `+ Add Allergen`, `Show Healthy Swap`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Slider** → `@components/slider.html` — `slider-continuous`, `slider-discrete`, `slider-range`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
