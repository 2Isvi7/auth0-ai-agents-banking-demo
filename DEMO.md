# DEMO.md — Acme Bank · Auth0 for AI Agents (pagos internacionales)

> Cliente ficticio "Acme Bank".

## Qué muestra
**Problema:** un tesorero de banca corporativa quiere que un agente de IA ejecute pagos internacionales, pero el banco no puede darle al agente una API key todopoderosa ni permitir que el LLM decida cuándo basta una aprobación.
**Respuesta Auth0:** el agente actúa con el JWT del propio tesorero y la autorización se aplica en el servidor (no en el prompt) en tres tiers según el monto.

| Tier | Monto (USD) | Control |
|---|---|---|
| 1 | < 25,000 | scope `iniciar:pago_internacional` |
| 2 | 25,000 – 500,000 | + step-up MFA (`amr: ['mfa']` en el token) |
| 3 | > 500,000 | + aprobación asíncrona del Director General vía Guardian push (CIBA-style, vía Management API) |

## Features de Auth0 usadas
- OIDC/Universal Login (SPA, Auth Code + PKCE) con `@auth0/auth0-react`
- API (Resource Server) con scopes como RBAC del agente; roles `Tesorero` y `Director General`
- Step-up MFA contextual (`acr_values` / claim `amr`)
- Guardian push + biometría enviado por la Management API (app M2M) al DG
- Separation of Duties (el tesorero no puede aprobar sus pagos) y auditoría por `sub`
- No usa: CIBA nativo, Token Vault, FGA, RAR, MCP

## Arquitectura
```
Tesorero Portal (React+Vite :3000) --JWT--> Acme Bank API (Express :3001) --M2M--> Auth0 (Mgmt API, Guardian)
        ^------------- SSE ---------------   | agent loop: checkJwt -> scope -> policy engine -> tool
                                             +--> push --> Auth0 Guardian en el celular del DG
```

## Layout
- `acmebank-api/` — Express: resource server, agente LLM (SSE), motor de política, trigger de Guardian push (`index.js`)
- `acmebank-tesorero-portal/` — SPA React: `/` dashboard, `/agente` chat, `/pago-pendiente`, `/dg-aprobacion`, `/historial`
- `acmebank-director-portal/` — Next.js 14, heredado del demo SecureHealth (SSO, Organizations, step-up). No es el foco.
- `docs/` — `AUTH0-TENANT.md` (alta del tenant paso a paso), `SETUP.md`, `ARCHITECTURE.md`, `CHECKLIST.md`, `TROUBLESHOOTING.md`
- `CLAUDE.md` — guía para Claude Code; `README.md` — quickstart

## Cómo correr
| Servicio | Puerto | Comando |
|---|---|---|
| API | 3001 | `cd acmebank-api && npm start` |
| Tesorero portal | 3000 | `cd acmebank-tesorero-portal && npm run dev` |
| Director portal (opcional) | 4000 | `cd acmebank-director-portal && npm run dev` |

## Variables de entorno (solo nombres)
- `acmebank-api/.env`: `PORT`, `ISSUER_BASE_URL`, `AUDIENCE`, `AUTH0_MGMT_DOMAIN`, `AUTH0_MGMT_CLIENT_ID`, `AUTH0_MGMT_CLIENT_SECRET`, `AUTH0_DG_USER_ID`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AGENT_MODEL`, `PORTAL_URL`
- `acmebank-tesorero-portal/.env`: `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`
- `acmebank-director-portal/.env.local`: `AUTH0_SECRET`, `AUTH0_BASE_URL`, `AUTH0_ISSUER_BASE_URL`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_ORGANIZATION_ID`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`
- Plantillas: `.env.example` en api y tesorero. Tenant: `docs/AUTH0-TENANT.md`. Audience: `https://api.acmebank.demo`.

## Guion de demo
`docs/CHECKLIST.md` (pre-vuelo) y la sección "Qué demuestra" del `README.md`. Flujo: pago pequeño (tier 1) -> pago medio (re-login con MFA) -> pago grande (push al DG, pantalla `/pago-pendiente`, aprobar en `/dg-aprobacion`).

## Gotchas
- El director portal arranca con `NODE_TLS_REJECT_UNAUTHORIZED=0` a propósito (quirk del SDK en dev). No usar fuera de la demo.
- Guardian push requiere que el DG esté enrolado y que la M2M tenga permisos sobre la Management API (ver `docs/TROUBLESHOOTING.md`).
- El tenant de demo expiró/rotó posiblemente: hay que recrearlo con `docs/AUTH0-TENANT.md`.

## No está en el repo (guardado localmente)
- `.env*` de los 3 servicios -> `~/Documents/_secrets-backup/auth0-ai-agents-banking-demo/`
- Video y audio de la demo (`Crestline Finance - AI Summit Demo.mp4/.m4a`, `.demo-tools/` con transcripción) -> `~/Documents/_archive-media/auth0-ai-agents-banking-demo/`
- `DEMO_INSTRUCTIONS` (guion SecureHealth heredado), `.claude/`, `.git.backup/` (solo en la carpeta original)

## Cómo revivirlo
1. `git clone` y restaurar los `.env*` desde `_secrets-backup` (o crear tenant nuevo con `docs/AUTH0-TENANT.md` y llenar los `.env.example`).
2. `npm install` en `acmebank-api` y `acmebank-tesorero-portal` (y director portal si se quiere).
3. Enrolar al DG en Guardian Push y poner su user id en `AUTH0_DG_USER_ID`; apuntar `OPENAI_*` a un LLM compatible con OpenAI.
4. Arrancar API y portal y seguir `docs/CHECKLIST.md`.
