# ADR 0001: Stack and monorepo

Status: accepted

## Context
A review console with a typed agent runtime, an API and a UI, built in a 60-minute session and easy to extend.

## Decision
pnpm workspaces + Turborepo. NestJS 11 API, Next.js 16 web, PostgreSQL 17 via Prisma 7 (`@prisma/adapter-pg`).
Shared packages: `contracts` (zod), `agents` (pure TS runtime), `db` (Prisma). Libraries compile to CommonJS `dist/`.
The web app reaches the API through a Next.js rewrite of `/v1/*`, so there is no CORS.

## Consequences
One schema per concept, shared by form, upload, seed, API and UI. `agents` is testable without a database and can move to
a worker unchanged. Packages must be built before dependants (`turbo` handles `^build`).
