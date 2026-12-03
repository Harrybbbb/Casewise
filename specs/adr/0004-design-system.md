# ADR 0004: Design system

Status: accepted

## Context
Analysts read evidence for hours and must be able to defend decisions. Generated UIs tend to look alike and over-decorate.

## Decision
shadcn/ui (new-york, neutral) with only tokens customised in `globals.css`: warm low-chroma neutrals (hue 85), ink primary,
one functional blue, and approve / refer / reject tones reserved for meaning. IBM Plex Sans and Mono. Borders instead of
shadows (Tailwind shadow tokens are remapped so only overlays have elevation). All colour decisions live in
`features/reviews/presentation.ts`; components render tones through `StatusBadge`.

Principles: navigation recedes (dimmed sidebar); structure comes from hairlines and spacing, not nested cards; colour
means something or it isn't there, and always comes with an icon and a text label; every claim shows its evidence; AI
output is labelled as a recommendation, never as a fact or an action.

Banned: gradients, glows and glassmorphism; purple or indigo accents; sparkle or magic-wand icons for AI; emoji as icons
or bullets; coloured tiles behind icons; hero sections, feature-card or bento grids; fake numbers or placeholder names;
`rounded-2xl` everywhere and shadows on every surface; toasts for inline feedback; spinners for page loads (use
layout-matching skeletons); Title Case and exclamation marks; hover animations that move layout.

Sizes: 13 px for dense rows, 14 px body, 20 px page titles, 24 px for the verdict only. 4 px spacing base; radius 6 px
(badges 4 px, dialogs 8 px). Detail pages use `minmax(0,1fr) 380px` with a 24 px gap.

## Consequences
Upgrading shadcn components is a regeneration, not a merge. Dark-mode tokens exist; a toggle is future work.
