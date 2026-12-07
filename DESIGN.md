---
name: Threadline Operations
description: An apparel operations workspace built around clear stock signals and calm, fast scanning.
colors:
  primary: '#206b62'
  primary-dark-mode: '#63c9bc'
  graphite: '#151719'
  graphite-surface: '#1b1e20'
  paper: '#f5f6f3'
  paper-surface: '#ffffff'
  text-light: '#1f2726'
  text-dark: '#ebe5d9'
typography:
  display:
    fontFamily: 'Arial, Helvetica, system-ui, sans-serif'
    fontSize: '30px'
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: '-0.02em'
  body:
    fontFamily: 'Arial, Helvetica, system-ui, sans-serif'
    fontSize: '16px'
    lineHeight: 1.5
  label:
    fontFamily: 'Arial, Helvetica, system-ui, sans-serif'
    fontSize: '12px'
    fontWeight: 500
rounded:
  tag: '6px'
  control: '8px'
  card: '12px'
  catalog: '14px'
spacing:
  1: '4px'
  2: '8px'
  3: '12px'
  4: '16px'
  6: '24px'
components:
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '#ffffff'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '40px'
  button-primary-dark-mode:
    backgroundColor: '{colors.primary-dark-mode}'
    textColor: '#15201f'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '40px'
  catalog-card:
    backgroundColor: '{colors.graphite-surface}'
    textColor: '{colors.text-dark}'
    rounded: '{rounded.card}'
    padding: '16px'
---

# Design System: Threadline Operations

## Overview

**Creative North Star: "Emission Rail"**

Threadline is a working surface for apparel operations. The visual system gives staff a quiet, graphite-first canvas where style identity, variant cues, and inventory state can be compared at a glance. A restrained spectral teal marks the primary action and healthy stock; amber and red remain reserved for attention states.

The light theme keeps the same hierarchy and horizontal stock-register language on pale neutral surfaces. Cards stay factual and compact rather than decorative; details and edit work live in a focused side drawer, while destructive actions remain separate and explicit.

**Key Characteristics:**

- Operational density with clear, quick scanning.
- Neutral surfaces with a sparing teal accent.
- Horizontal stock lines communicate state alongside text.
- Hover and focus are brief, visible, and tied to the active card.

## Colors

The palette pairs graphite and warm paper neutrals with one teal accent whose contrast adapts to the selected theme.

### Primary

- **Deep Rail Teal** (`{colors.primary}`): Primary actions and interactive emphasis in light mode.
- **Signal Teal** (`{colors.primary-dark-mode}`): The same accent family, brightened for primary actions and healthy stock in dark mode.

### Neutral

- **Graphite** (`{colors.graphite}`) and **Graphite Surface** (`{colors.graphite-surface}`): Dark-mode page ground and raised working surfaces.
- **Warm Paper** (`{colors.paper}`) and **Paper Surface** (`{colors.paper-surface}`): Light-mode page ground and cards.
- **Ink** (`{colors.text-light}`) and **Warm Chalk** (`{colors.text-dark}`): High-priority text in light and dark themes.
- Muted text and borders stay theme-specific and subordinate to the content.

### Named Rules

**The Rail Rule.** Stock condition is always paired with readable text; color or line pattern never carries the meaning alone.

## Typography

**Display Font:** Arial, Helvetica, system-ui, sans-serif  
**Body Font:** Arial, Helvetica, system-ui, sans-serif  
**Label/Mono Font:** No separate label or monospace face.

**Character:** Compact, neutral, and familiar to staff moving quickly through operational records. Numerals use tabular alignment where quantities are compared.

### Hierarchy

- **Display** (650, 30px, 1.15): Route titles and primary page headings.
- **Headline** (650, 16px, 1.3): Catalog and drawer section headings.
- **Title** (650, 17px, 1.3): Product names and high-priority card content.
- **Body** (400, 14–16px, 1.5): Descriptions, explanations, and operational detail.
- **Label** (500–600, 11–12px): SKU, category, filters, and supporting inventory metadata.

### Named Rules

**The Scan-First Rule.** Use weight and spacing before adding decorative type treatments; keep codes and quantities easy to compare.

## Layout

The operations shell keeps familiar navigation beside a wide, centered work area. The Products surface uses a concise title and filter row above a responsive auto-fit card grid. Cards collapse to one column on narrow screens; search moves into the filter row while secondary navigation collapses behind the menu button. Spacing follows a 4px base rhythm, with 8–16px inside compact groups and 24px between larger sections.

## Elevation & Depth

Surfaces are flat at rest and separated with full, quiet borders. A soft offset shadow appears on hover; the active card lifts 3px and scales 1.5%. The side drawer is the single elevated task layer. Reduced-motion preferences remove nonessential transitions.

### Shadow Vocabulary

- **Card hover** (`0 8px 18px rgb(0 0 0 / 0.18)`): Briefly separates the card under the pointer.

### Named Rules

**The Quiet Rest Rule.** Do not add a shadow to every surface; elevation belongs to an active interaction or focused task.

## Shapes

Controls use gently rounded 8px corners, product cards use 12px corners, and the catalog shell uses 14px. Borders surround the full surface; no one-sided accent bars. Compact color, size, and stock labels use smaller 6px corners rather than oversized pills.

## Components

### Buttons

- **Shape:** Compact rounded corners (8px), 40px minimum height.
- **Primary:** Teal fill with theme-appropriate foreground; concise action labels.
- **Hover / Focus:** Slight color shift on hover; clear 2px accent focus ring.
- **Secondary:** Neutral raised surface with a full border and no competing shadow.

### Chips

- **Style:** Quiet neutral fill or border, 6px corners, small readable label.
- **State:** Stock state uses a label plus solid, dashed, or double horizontal register.

### Cards / Containers

- **Corner Style:** 12px cards inside a 14px catalog shell.
- **Background:** Theme surface with a subtle full border.
- **Shadow Strategy:** Flat at rest; soft lift only on hover.
- **Internal Padding:** 16px for product identity, tags, and stock summary.

### Inputs / Fields

- **Style:** Theme surface, full neutral stroke, 8px corners, 40px control height.
- **Focus:** 2px accent outline with visible offset.
- **Error / Disabled:** Keep the message textual; disabled controls visibly reduce emphasis and block submission.

### Navigation

- **Style:** Fixed-width dark rail on wide screens; compact menu on mobile.
- **State:** Active route uses a full border and surface tint, not a decorative side stripe.

### Stock Register

- **Style:** Short horizontal line paired with a readable stock label.
- **State:** Solid teal for healthy, dashed amber for low, and double red for out-of-stock.

## Do's and Don'ts

### Do:

- **Do** keep product names, style codes, variant labels, and available counts visible in the catalog.
- **Do** preserve the stock register's text-plus-line meaning in both themes.
- **Do** keep theme colors, focus indicators, and disabled states legible.
- **Do** use existing catalog facts and variant labels when no product photography is provided.

### Don't:

- **Don't** use a one-sided accent bar to signal hover, selection, or stock state.
- **Don't** use color alone to communicate inventory condition.
- **Don't** invent product photography or garment claims.
- **Don't** add decorative gradients, shadows at rest, or motion that slows routine scanning.

## Customer Storefront

The public storefront extends the Emission Rail in warm paper and graphite, with quiet full borders and restrained teal for actions. The home surface is a category index backed by a build-time catalog snapshot; `/shop` remains the catalog, and product photos are shown only when they exist. Staff catalog changes appear after the next site Publish. The product preview keeps missing imagery explicit rather than substituting a generic garment. Category and audience labels come from the catalog; unassigned audiences remain in the general listing.

Customer-facing pages default to light theme and remember a choice only after the visitor changes it. Dark mode uses the same content hierarchy with higher-contrast paper text and full borders. Account fields remain task-focused: customers can edit their own display name and phone number, while account email and credentials remain with Supabase Auth.

Dashboard analytics use explicit axes, recorded-month gaps, and an expandable data table. Range controls apply the same rolling interval to category and monthly summaries; no chart glow or decorative area fill obscures the figures.
