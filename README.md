# Acme Bank — Auth0 for AI Agents Demo

Demo técnico que muestra cómo **Auth0 asegura un agente de IA** que ejecuta pagos internacionales en un entorno de banca corporativa.

El escenario: un **tesorero** usa un agente conversacional para iniciar pagos. Según el monto, la autorización escala entre tres tiers — desde validación de scope hasta aprobación humana asíncrona vía **Auth0 Guardian push** al Director General.

> 🎯 **Audiencia:** SEs de Auth0 que quieren demostrar patrones de identidad para agentes de IA a equipos de ingeniería.

---

## 🔐 Qué demuestra

| Patrón Auth0 for AI | Cómo lo vas a ver |
|---|---|
| **Token del usuario, no API key del agente** | El agente usa el JWT del tesorero en cada tool call |
| **Scopes OAuth como RBAC del agente** | `iniciar:pago_internacional` vs `aprobar:pago_internacional` |
| **Step-up MFA contextual** | Tier 2+ requiere `amr: ['mfa']` en el token |
| **Human-in-the-Loop asíncrono** | Tier 3 dispara Guardian push al DG con biometría |
| **Separation of Duties** | El tesorero nunca puede auto-aprobar sus propios pagos |
| **Auditoría por identidad real** | Cada acción queda trazada al `sub` del JWT |

---

## 🏗️ Arquitectura

```
┌──────────────────┐      ┌──────────────────┐      ┌─────────────────┐
│  Tesorero Portal │      │   Acme Bank API │      │   Auth0 Tenant  │
│  React + Vite    │◄────►│   Express + LLM  │◄────►│  OIDC · Guardian│
│  :3000           │ SSE  │   :3001          │ M2M  │  Management API │
└────────┬─────────┘      └────────┬─────────┘      └────────┬────────┘
         │                         │                         │
         │ JWT (user)              │ JWT propagado           │ Guardian push
         │                         │                         │
         ▼                         ▼                         ▼
   Browser del               Agent loop:                Device del
   Tesorero                  checkJwt →                 Director General
                             scope →                    (biometría)
                             policy engine →
                             tool call
```

---

## ⚡ Quickstart

**Requisitos:** Node.js 20+, un tenant Auth0, ~30 min de setup.

```bash
# 1. Clonar
git clone <tu-fork>
cd acmebank-auth0-ai-demo

# 2. Instalar dependencias
(cd acmebank-api && npm install)
(cd acmebank-tesorero-portal && npm install)

# 3. Configurar Auth0 (ver docs/AUTH0-TENANT.md)
#    Crea API, SPA, M2M, roles, users, enrolla Guardian

# 4. Configurar env vars
cp acmebank-api/.env.example acmebank-api/.env
cp acmebank-tesorero-portal/.env.example acmebank-tesorero-portal/.env
# (editar con los valores de tu tenant)

# 5. Correr (en terminales separadas)
(cd acmebank-api && npm start)                   # :3001
(cd acmebank-tesorero-portal && npm run dev)     # :3000

# 6. Abrir http://localhost:3000
```

---

## 📚 Documentación

Sigue en este orden la primera vez:

1. **[docs/AUTH0-TENANT.md](docs/AUTH0-TENANT.md)** — Configurar el tenant paso a paso (API, apps, scopes, roles, users, Guardian).
2. **[docs/SETUP.md](docs/SETUP.md)** — Instalar, configurar `.env`, correr los servicios.
3. **[docs/CHECKLIST.md](docs/CHECKLIST.md)** — Verificación pre-demo (10 minutos antes de presentar).
4. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Diagrama técnico, referencias a código, flujos de los 3 tiers.
5. **[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)** — Problemas comunes y cómo resolverlos en vivo.

---

## 🎬 Flujo de la demo

1. **Login** con el usuario **Tesorero** (pasa MFA).
2. Pide un pago chico (ej: *"Paga USD 5,000 a Proveedor ABC"*) → **Tier 1**, se ejecuta al instante.
3. Pide un pago mediano (ej: *"USD 150,000 de nómina"*) → **Tier 2**, ejecuta con MFA verificada en sesión.
4. Pide un pago grande (ej: *"USD 2,000,000 a Proveedor Global Corp"*) → **Tier 3**:
   - El portal entra a pantalla de espera.
   - El **Director General** recibe un **Guardian push** en su teléfono.
   - Aprueba con biometría → el tesorero ve la actualización en tiempo real vía SSE.

---

## 🧰 Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 · Vite · [@auth0/auth0-react](https://github.com/auth0/auth0-react) 2.16 |
| API | Express 5 · [express-oauth2-jwt-bearer](https://github.com/auth0/node-oauth2-jwt-bearer) 1.8 |
| Agente | OpenAI SDK · modelo configurable (ej. Claude Haiku / GPT-4o) |
| Identity | Auth0 · Guardian · Management API · SSE |

---

## 📁 Estructura del repo

```
.
├── README.md                      ← este archivo
├── LICENSE                        ← MIT
├── CLAUDE.md                      ← notas internas para Claude Code
├── docs/
│   ├── AUTH0-TENANT.md            ← setup del tenant
│   ├── SETUP.md                   ← setup del código
│   ├── ARCHITECTURE.md            ← diseño técnico
│   ├── CHECKLIST.md               ← pre-demo
│   └── TROUBLESHOOTING.md         ← problemas comunes
├── acmebank-api/                 ← Resource Server + agente
│   ├── .env.example
│   ├── index.js
│   └── package.json
└── acmebank-tesorero-portal/     ← SPA del tesorero
    ├── .env.example
    ├── src/
    └── package.json
```

> El directorio `acmebank-director-portal/` contiene un demo legacy (SecureHealth B2B). No forma parte del flujo Auth0 for AI; ignóralo salvo que te interese el caso B2B SSO/Organizations.

---

## 📄 Licencia

MIT — ver [LICENSE](LICENSE).

---

## 🙋 Soporte

Este es un demo de campo mantenido por el equipo SE de Auth0. Para preguntas internas: `#field-demos-auth0-for-ai` en Slack. Para issues reproducibles, abre un issue en GitHub.
