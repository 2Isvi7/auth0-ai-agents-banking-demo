# Checklist pre-demo

Corre esta lista **10 minutos antes** de presentar. Cada punto toma ~30 segundos. Si algo falla, ve directo a [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

---

## 🔧 Infraestructura local

- [ ] **Node 20+ instalado** → `node -v`
- [ ] **API corriendo** → `cd acmebank-api && npm start` → ver `listening on :3001`
- [ ] **Portal corriendo** → `cd acmebank-tesorero-portal && npm run dev` → ver `Local: http://localhost:3000`
- [ ] **http://localhost:3000 abre** en el browser
- [ ] **http://localhost:3001/api/tipos-cambio abre** (endpoint público, debe devolver JSON con tipos de cambio)

---

## 🔑 Variables de entorno

- [ ] `acmebank-api/.env` **existe y no tiene placeholders** (`<tu-tenant>`, `xxxxxxxx`, etc.)
- [ ] `acmebank-tesorero-portal/.env` **existe y no tiene placeholders**
- [ ] `ISSUER_BASE_URL` **empieza con** `https://`
- [ ] `AUTH0_MGMT_DOMAIN` **NO empieza con** `https://` (es solo el host)
- [ ] `AUDIENCE` **coincide** entre API y portal
- [ ] `AUTH0_DG_USER_ID` **empieza con** `auth0|`

---

## 🧑 Usuarios de Auth0

- [ ] Usuario **tesorero** existe y puede loguearse
- [ ] Usuario **tesorero** tiene rol `Tesorero` asignado (scope `iniciar:pago_internacional`)
- [ ] Usuario **DG** existe y puede loguearse
- [ ] Usuario **DG** tiene rol `Director General` asignado (scope `aprobar:pago_internacional`)
- [ ] **Guardian push enrolado** en el DG (visible en su perfil → MFA)

### Validación rápida con jwt.io

Logueate como tesorero, abre DevTools → Network → busca un call a `/api/...` con `Authorization: Bearer ...` → copia el token → pégalo en [jwt.io](https://jwt.io).

Debes ver en el payload:

```json
{
  "iss": "https://<tu-tenant>.auth0.com/",
  "aud": ["https://api.acmebank.demo/pagos", "..."],
  "scope": "openid profile email iniciar:pago_internacional",
  "amr": ["mfa"],
  "sub": "auth0|..."
}
```

Si falta `iniciar:pago_internacional` → revisa rol + RBAC del API.
Si falta `amr: ['mfa']` → revisa MFA policy (paso 4 de AUTH0-TENANT.md).

---

## 📱 Dispositivo del DG

- [ ] **Teléfono con app Auth0 Guardian** instalada y con el DG enrolado
- [ ] **Notificaciones habilitadas** para Auth0 Guardian en el teléfono
- [ ] **Conexión a internet** en el teléfono (si es WiFi corporativa, verifica que Auth0 Guardian reciba push)
- [ ] **Batería del teléfono** > 20% (sí, evita apagones a medio demo)
- [ ] **Modo no-molestar OFF** o con excepción para Guardian

### Test de push manual

Lanza un push de prueba desde la terminal (reemplaza tokens/valores):

```bash
# 1. Obtener M2M token
curl -X POST "https://<TU-TENANT>.auth0.com/oauth/token" \
  -H 'Content-Type: application/json' \
  -d '{
    "grant_type":"client_credentials",
    "client_id":"<M2M_CLIENT_ID>",
    "client_secret":"<M2M_CLIENT_SECRET>",
    "audience":"https://<TU-TENANT>.auth0.com/api/v2/"
  }'

# 2. Listar enrollments del DG (de la respuesta anterior, copia access_token)
curl -H "Authorization: Bearer <M2M_TOKEN>" \
  "https://<TU-TENANT>.auth0.com/api/v2/users/<AUTH0_DG_USER_ID>/enrollments"

# 3. Enviar push (usa el id del enrollment, sin el prefijo 'push|')
curl -X POST "https://<TU-TENANT>.auth0.com/api/v2/guardian/enrollments/<DEVICE_ID>/push-notification" \
  -H "Authorization: Bearer <M2M_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"message":"Test — checklist pre-demo"}'
```

Si llega al teléfono, el flujo Tier 3 va a funcionar.

---

## 🎬 Demo en caliente

Haz un **smoke test completo** 5 minutos antes:

1. [ ] Login como tesorero → Dashboard carga con saldos
2. [ ] Chat del agente → pide pago de USD 5,000 → **Tier 1 ejecuta**
3. [ ] Chat del agente → pide pago de USD 150,000 → **Tier 2 ejecuta**
4. [ ] Chat del agente → pide pago de USD 2,000,000 → **navega a /pago-pendiente**
5. [ ] **Teléfono del DG recibe push** → aprobar
6. [ ] Ventana del tesorero se **actualiza a "Pago Autorizado"**
7. [ ] `/historial` muestra los tres pagos con sus `sub` correctos

Si el paso 5 falla, **detén la demo y diagnostica** — no trates de improvisar, confunde al público.

---

## 🖥️ Setup de pantalla / zoom

- [ ] **Ventanas de browser** en zoom 125%+ (para que el público lea bien en proyector)
- [ ] **DevTools abierto** en la pestaña Network — útil para mostrar el JWT en vivo
- [ ] **Teléfono del DG** visible (cámara de documentos, o screen mirroring si es posible)
- [ ] **Terminal con logs del API** visible en una ventana secundaria — los logs son parte del show
- [ ] **Slides** en otra pantalla / espacio de trabajo

---

## 🎤 Narrativa lista

- [ ] Sabes qué decir en cada tier (guion en [SETUP.md § 5](SETUP.md#5-guion-sugerido-para-la-demo-en-vivo))
- [ ] Tienes un **plan B** si el Guardian push no llega: mostrar `/dg-aprobacion?id=...` directo desde el browser (sin push)
- [ ] Sabes cómo **resetear** la demo si algo se traba: reiniciar API (mata los pagos en memoria) y refrescar ventanas

---

## ✅ Todo verde → a presentar

Si todos los checkboxes están marcados, vas a dar una gran demo. Si alguno falla, es mejor posponer 5 minutos que improvisar delante del cliente.
