# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Acme Bank — Auth0 for AI Agents Demo**

Three independent services showcasing Auth0 identity and AI agent authorization patterns for corporate banking (Acme Bank). All three must run simultaneously.

| Service | Tech | Port | Purpose |
|---|---|---|---|
| `acmebank-tesorero-portal` | React + Vite | 3000 | Tesorero portal — AI agent for international payments, Human-in-the-Loop, step-up MFA |
| `acmebank-director-portal` | Next.js 14 | 4000 | Director General / Admin portal — legacy SecureHealth B2B demo (SSO, Organizations, Step-Up MFA, AI Agent) |
| `acmebank-api` | Express (Node.js) | 3001 | Central API / Resource Server — JWT validation, RBAC via scopes, AI agent backend, SSE, Guardian push |

**Active demo focus:** `acmebank-tesorero-portal` + `acmebank-api`  
**Auth0 tenant (Acme Bank):** configured in each service's `.env`  
**API audience:** `https://api.acmebank.demo`

## Running the services

```bash
# Terminal 1 – API
cd acmebank-api && npm start

# Terminal 2 – Tesorero portal (main demo)
cd acmebank-tesorero-portal && npm run dev

# Terminal 3 – Director portal (legacy, not the focus)
cd acmebank-director-portal && npm run dev
```

The director portal dev command includes `NODE_TLS_REJECT_UNAUTHORIZED=0` intentionally (Auth0 SDK TLS quirk in dev).

## Architecture

### Auth0 for AI — Payment Authorization Tiers

The Tesorero uses an AI agent to initiate international payments. Authorization is enforced at the API level based on the token's scopes and `amr` (MFA) claim:

| Tier | Amount (USD) | Gate |
|---|---|---|
| 1 | < USD 25,000 | Tesorero scope only (`iniciar:pago_internacional`) |
| 2 | USD 25,000–500,000 | Step-up MFA (token must have `amr: ['mfa']`) |
| 3 | > USD 500,000 | Step-up MFA + Director General Guardian push approval |

### Tesorero portal (`acmebank-tesorero-portal/src/`)

React + Vite SPA with route-based screens:

- `/` — `Dashboard`: account balances (MXN/USD/EUR), FX rates, recent audit trail. Fetches from `GET /api/posicion`.
- `/agente` — `ChatAgent`: streaming AI chat. Sends prompts to `POST /api/agente/chat` (SSE). Handles `requires_stepup` events (saves state → `loginWithRedirect` with MFA → restores from `sessionStorage`) and `requires_dg_approval` events (navigates to `/pago-pendiente`).
- `/pago-pendiente` — `PaymentApproval`: real-time SSE waiting screen. Connects to `GET /api/pagos/:id/estados`. Shows approval link for DG during demo.
- `/dg-aprobacion` — `DGApproval`: Director General approval page. Forces MFA login (`acr_values`), verifies `aprobar:pago_internacional` scope, calls `POST /api/pagos/:id/aprobar` or `/rechazar`.
- `/historial` — `AuditTrail`: full event log, auto-refreshes every 10s.

Auth0Provider is in `App.jsx` (not `main.jsx`) so `onRedirectCallback` can use `useNavigate` to restore `appState.returnTo` after step-up redirects.

### Central API (`acmebank-api/index.js`)

Express server acting as the OAuth 2.0 Resource Server + AI Agent host.

**Acme Bank endpoints:**

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/tipos-cambio` | none | FX rates (USD/MXN, EUR/MXN, GBP/MXN) |
| `GET /api/posicion` | checkJwt | Account balances |
| `GET /api/historial` | checkJwt | Audit log |
| `GET /api/pagos/:id` | checkJwt | Payment details |
| `POST /api/agente/chat` | checkJwt + `iniciar:pago_internacional` | AI agent SSE stream |
| `GET /api/pagos/:id/estados` | open SSE | Real-time payment status |
| `POST /api/pagos/:id/aprobar` | checkJwt + `aprobar:pago_internacional` | DG approves |
| `POST /api/pagos/:id/rechazar` | checkJwt + `aprobar:pago_internacional` | DG rejects |

**Guardian push flow:** when Tier 3 triggers, the API gets an M2M token, finds the DG's Guardian enrollment via Management API, and calls `POST /api/v2/guardian/enrollments/{id}/push-notification`.

**Legacy SecureHealth endpoints** (`/api/my-records`, `/api/patients`, etc.) are preserved at the bottom of `index.js` for the director portal.

### Director portal (`acmebank-director-portal`)

Unchanged Next.js 14 app — legacy SecureHealth B2B demo. Still works with the same API (legacy endpoints). Uses a different Auth0 tenant (SecureHealth).

## Environment variables

Each service has its own env file — do not mix them:

- `acmebank-tesorero-portal/.env` — `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`
- `acmebank-director-portal/.env.local` — `AUTH0_SECRET`, `AUTH0_BASE_URL`, `AUTH0_ISSUER_BASE_URL`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_ORGANIZATION_ID`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`
- `acmebank-api/.env` — `PORT` (3001), `ISSUER_BASE_URL`, `AUDIENCE`, `AUTH0_MGMT_DOMAIN`, `AUTH0_MGMT_CLIENT_ID`, `AUTH0_MGMT_CLIENT_SECRET`, `AUTH0_DG_USER_ID`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AGENT_MODEL`, `PORTAL_URL`

## Linting

```bash
# Tesorero portal only
cd acmebank-tesorero-portal && npm run lint
```
