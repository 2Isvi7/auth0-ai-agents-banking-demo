# Setup del código

Esta guía asume que **ya terminaste [AUTH0-TENANT.md](AUTH0-TENANT.md)** y tienes a la mano los valores del tenant.

---

## 📋 Prerequisitos

- **Node.js 20+** (recomendado 20 LTS o superior — Express 5 y Vite 8 requieren Node moderno)
- **npm** (viene con Node) o pnpm/yarn si prefieres
- Un **cliente OpenAI-compatible** con API key (OpenAI, Azure OpenAI, LiteLLM proxy, etc.)
- **Git**

Verifica:

```bash
node -v      # >= 20
npm -v       # >= 10
git --version
```

---

## 1. Clonar e instalar

```bash
git clone <tu-fork-del-repo>
cd acmebank-auth0-ai-demo

# API
cd acmebank-api
npm install
cd ..

# Portal del tesorero
cd acmebank-tesorero-portal
npm install
cd ..
```

---

## 2. Configurar variables de entorno

### 2.1 API

```bash
cp acmebank-api/.env.example acmebank-api/.env
```

Editar `acmebank-api/.env` con los valores del tenant (los que apuntaste en [AUTH0-TENANT.md § 10](AUTH0-TENANT.md#10-resumen-de-valores-capturados)):

| Variable | De dónde sale |
|---|---|
| `ISSUER_BASE_URL` | `https://<tu-tenant>.auth0.com` |
| `AUDIENCE` | Identifier de la API (paso 1) |
| `AUTH0_MGMT_DOMAIN` | `<tu-tenant>.auth0.com` (sin `https://`) |
| `AUTH0_MGMT_CLIENT_ID` | Client ID del M2M (paso 3) |
| `AUTH0_MGMT_CLIENT_SECRET` | Client Secret del M2M |
| `AUTH0_DG_USER_ID` | `auth0|...` del DG (paso 7) |
| `OPENAI_API_KEY` | Tu key OpenAI / proxy |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` o tu proxy |
| `AGENT_MODEL` | `gpt-4o-mini`, `claude-haiku-4-5`, etc. |
| `PORTAL_URL` | `http://localhost:3000` |

### 2.2 Portal del tesorero

```bash
cp acmebank-tesorero-portal/.env.example acmebank-tesorero-portal/.env
```

Editar `acmebank-tesorero-portal/.env`:

| Variable | Valor |
|---|---|
| `VITE_AUTH0_DOMAIN` | `<tu-tenant>.auth0.com` (sin `https://`) |
| `VITE_AUTH0_CLIENT_ID` | Client ID de la SPA (paso 2) |
| `VITE_AUTH0_AUDIENCE` | Mismo valor que `AUDIENCE` del API |

> ⚠️ **Las variables de Vite deben empezar con `VITE_`**. Si no, el build las ignora.

---

## 3. Correr los servicios

Abre **dos terminales**:

### Terminal 1 — API

```bash
cd acmebank-api
npm start
```

Salida esperada:

```
✅ Acme Bank API listening on http://localhost:3001
```

### Terminal 2 — Portal del tesorero

```bash
cd acmebank-tesorero-portal
npm run dev
```

Salida esperada:

```
  VITE v8.x.x  ready in XXX ms

  ➜  Local:   http://localhost:3000/
```

---

## 4. Probar el flujo

1. Abrir **http://localhost:3000**.
2. Click en **Iniciar sesión** → se te redirige a Auth0.
3. Login con `tesorero@acmebank.demo` + contraseña + MFA (Guardian push o OTP).
4. Debes ver el **Dashboard** con saldos de 3 monedas y tipos de cambio.
5. Ir a **Agente** (ícono 🤖 en el menú).
6. Probar los tres tiers:

### Tier 1 — pago chico

```
Paga USD 5,000 a Proveedor ABC por servicios de logística
```

Debe ejecutar al instante y mostrar una referencia `PAY-BB-XXXXXX`.

### Tier 2 — pago mediano

```
Realiza la nómina de USD 150,000 a nuestros ejecutivos
```

Debe ejecutar igual de rápido, pero el status badge indicará que se validó MFA.

### Tier 3 — pago grande (Guardian push)

```
Necesito pagar USD 2,000,000 a Proveedor Global Corp por el contrato anual
```

Debe:

- Mostrar el badge `🔐 Escalando al Director General`.
- Navegar a `/pago-pendiente?id=PAY-BB-XXXXXX` con un spinner.
- **En paralelo**, el teléfono del DG recibe un **Guardian push** con el mensaje:
  ```
  Acme Bank — Autorizar USD 2,000,000.00 a Proveedor Global Corp
  ```

> 💡 Si la notificación no llega, revisa [TROUBLESHOOTING.md](TROUBLESHOOTING.md#guardian-push-no-llega).

7. Aprobar desde el DG:
   - En un navegador aparte (o ventana incógnito), abrir `http://localhost:3000/dg-aprobacion?id=PAY-BB-XXXXXX`.
   - Login como `dg@acmebank.demo` (forzará MFA con `acr_values`).
   - Click **✅ Autorizar Pago**.
   - Volver a la ventana del tesorero → debe actualizarse en tiempo real a **Pago Autorizado**.

---

## 5. Guion sugerido para la demo en vivo

> Tiempo total: ~10 minutos de demo activa.

| Minuto | Qué dices / haces | Qué mostrar en pantalla |
|---|---|---|
| 0:00 | Intro: "voy a mostrar cómo Auth0 asegura un agente de IA en 3 niveles escalonados" | Dashboard del tesorero |
| 1:00 | "Tier 1 — el agente usa solo el scope OAuth del tesorero" | Chat: pide USD 5,000 |
| 2:30 | "Tier 2 — mismo flujo, pero el token ya trae `amr: mfa`" | Chat: pide USD 150,000 |
| 4:00 | "Tier 3 — aquí entra Human-in-the-Loop asíncrono" | Chat: pide USD 2,000,000 |
| 5:00 | Muestra el teléfono con la notificación Guardian | 📱 Guardian push |
| 6:00 | Aprueba con biometría en el teléfono (o en otro navegador con MFA) | /dg-aprobacion |
| 7:00 | Vuelve a la ventana del tesorero → se actualiza via SSE | Pago autorizado ✅ |
| 8:00 | Muestra `/historial` con el audit log completo | Traza con `sub` del tesorero y del DG |
| 9:00 | Resume: scope → MFA → HIL async, todo heredado del tenant Auth0 | Slide de cierre |

Antes de la demo, corre el checklist en [CHECKLIST.md](CHECKLIST.md).

---

## 6. Consejos para personalizar

- **Cambiar los umbrales de tiers:** `acmebank-api/index.js` línea ~374. Busca `usdEquivalent < 25000` y ajusta.
- **Cambiar el mensaje del Guardian push:** `acmebank-api/index.js` función `sendGuardianPushToDG`. El campo `message` es libre (máx ~240 chars).
- **Cambiar el modelo del LLM:** `AGENT_MODEL` en el `.env` del API.
- **Cambiar el system prompt:** `AGENT_SYSTEM_PROMPT` en `index.js` línea ~301.

---

## Próximos pasos

- Usa [CHECKLIST.md](CHECKLIST.md) antes de cada demo.
- Si algo falla, revisa [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
- Para entender el código en detalle, ver [ARCHITECTURE.md](ARCHITECTURE.md).
