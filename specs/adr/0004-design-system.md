# ADR 0004: Design system

Status: accepted

## Context
Analysts read evidence for hours and must be able to defend decisions. Generated UIs tend to look alike and over-decorate.

## Decision
shadcn/ui (new-york, neutral) with only tokens customised in `globals.css`: warm low-chroma neutrals (hue 85), ink primary,
one functional blue, and approve / refer / reject tones reserved for meaning. IBM Plex Sans and Mono. Borders instead of
shadows (Tailwind shadow tokens are remapped so only overlays have elevation). All colour decisions live in
`features/reviews/presentation.ts`; components render tones through `StatusBadge`. The ban list in the spec (§13.2) applies.

## Consequences
Upgrading shadcn components is a regeneration, not a merge. Dark-mode tokens exist; a toggle is future work.
