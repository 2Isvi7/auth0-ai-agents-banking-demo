# Configuración del tenant Auth0

Esta guía crea desde cero todo lo que la demo necesita en un tenant de Auth0. Tiempo estimado: **20–30 min** la primera vez.

Al terminar vas a tener:

- ✅ Una API (Resource Server) con dos scopes
- ✅ Una SPA (el portal del tesorero)
- ✅ Una app Machine-to-Machine (para Guardian push)
- ✅ Dos roles: `Tesorero` y `Director General`
- ✅ Dos usuarios de prueba con sus roles asignados
- ✅ MFA + Guardian habilitados, con el DG enrolado en Guardian Push

> 💡 **Tip:** ten a mano un editor de texto para ir pegando los valores que vas copiando. Los vas a usar en los `.env` al final.

---

## 📋 Prerequisitos

- Un tenant Auth0 (cualquier plan; **Guardian push** requiere tener activado Adaptive MFA o el factor Push en el tenant).
- Un dispositivo móvil con la app **Auth0 Guardian** instalada ([iOS](https://apps.apple.com/us/app/auth0-guardian/id1093447833) · [Android](https://play.google.com/store/apps/details?id=com.auth0.guardian)).
- Acceso de Administrador al Dashboard de Auth0.

---

## 1. Crear la API (Resource Server)

La API representa el recurso protegido. Es el `audience` del JWT.

1. En el dashboard: **Applications → APIs → + Create API**.
2. Completar:
   - **Name:** `Acme Bank API`
   - **Identifier:** `https://api.acmebank.demo/pagos`
     > ⚠️ Este identifier es el `audience` del JWT. No tiene que ser una URL real, solo un string único dentro de tu tenant.
   - **Signing Algorithm:** `RS256`
3. **Create**.
4. Ir a la pestaña **Permissions** de la API recién creada y añadir dos scopes:

| Scope | Descripción |
|---|---|
| `iniciar:pago_internacional` | Permite iniciar pagos vía el agente |
| `aprobar:pago_internacional` | Permite al Director General aprobar/rechazar pagos |

5. En la pestaña **Settings** de la API:
   - **RBAC:** ON
   - **Add Permissions in the Access Token:** ON  
     (Esto inyecta el claim `permissions` con los scopes del rol en cada JWT.)
6. **Save**.

📋 **Apunta:**
- `AUDIENCE` → `https://api.acmebank.demo/pagos`

---

## 2. Crear la SPA (portal del tesorero)

1. **Applications → Applications → + Create Application**.
2. **Name:** `Acme Bank - Tesorero Portal`
3. **Application Type:** `Single Page Application`
4. **Create**.
5. En **Settings** de la app, configurar:

| Campo | Valor |
|---|---|
| **Allowed Callback URLs** | `http://localhost:3000` |
| **Allowed Logout URLs** | `http://localhost:3000` |
| **Allowed Web Origins** | `http://localhost:3000` |
| **Allowed Origins (CORS)** | `http://localhost:3000` |

6. **Save Changes**.
7. En la pestaña **APIs** de la SPA, **autorizar la Acme Bank API** y marcar los dos scopes (`iniciar:pago_internacional`, `aprobar:pago_internacional`).
   > 💡 Aunque la misma SPA sirve tanto al tesorero como al DG, el scope que realmente obtiene cada uno depende del rol del usuario (paso 5 y 7).

📋 **Apunta:**
- `VITE_AUTH0_DOMAIN` → el dominio del tenant (ej: `my-tenant.us.auth0.com`)
- `VITE_AUTH0_CLIENT_ID` → el Client ID de esta SPA

---

## 3. Crear la app Machine-to-Machine (M2M)

El API usa esta app para llamar al Management API de Auth0 y disparar el Guardian push.

1. **Applications → Applications → + Create Application**.
2. **Name:** `Acme Bank - M2M Guardian`
3. **Application Type:** `Machine to Machine Applications`
4. **Create**.
5. Cuando pregunte qué API autorizar, elegir **Auth0 Management API**.
6. Seleccionar estas permisos (scopes) del Management API:

| Permission | Para qué |
|---|---|
| `read:users` | Listar enrollments del DG |
| `read:authentication_methods` | (Alternativa moderna a la anterior) |
| `read:guardian_enrollments` | Leer factores Guardian |
| `update:guardian_enrollments` | Disparar push notification |
| `create:authentication_factors` | (Opcional, para tests de enrollment) |

> ℹ️ Si tu tenant es nuevo y no aparece `update:guardian_enrollments`, prueba con `update:users` — Auth0 ha ido cambiando los nombres. El comportamiento requerido: que el M2M token pueda hacer `POST /api/v2/guardian/enrollments/{id}/push-notification`.

7. **Authorize**.

📋 **Apunta:**
- `AUTH0_MGMT_DOMAIN` → el dominio del tenant (mismo que `VITE_AUTH0_DOMAIN`)
- `AUTH0_MGMT_CLIENT_ID` → el Client ID del M2M
- `AUTH0_MGMT_CLIENT_SECRET` → el Client Secret del M2M

---

## 4. Activar MFA + Guardian

La demo exige MFA al tesorero (Tier 2+) y Guardian Push al DG (Tier 3).

### 4.1 Activar factores

1. **Security → Multi-factor Auth**.
2. Activar **Push Notification using Auth0 Guardian**.
3. (Opcional pero recomendado) activar también **One-time Password (OTP)** como fallback.
4. En **Policies**, elegir **Always** o **Use Adaptive MFA**:
   - **Always:** forza MFA en todos los logins (más simple para la demo).
   - **Adaptive:** solo cuando el ACR lo pide explícitamente (más realista en prod).

> 💡 Para que la demo funcione consistente: usa **Always**. Así el tesorero obtiene `amr: ['mfa']` en su login normal sin tener que disparar step-up explícito.

### 4.2 Confirmar que Guardian está habilitado

1. En la misma pantalla de MFA, abre la configuración de **Push Notification using Auth0 Guardian**.
2. Asegúrate que esté en estado **Enabled**.

---

## 5. Crear los roles

1. **User Management → Roles → + Create Role**.
2. Crear **dos roles**:

| Nombre del rol | Descripción | Permisos |
|---|---|---|
| `Tesorero` | Corporate treasurer | `iniciar:pago_internacional` (de `Acme Bank API`) |
| `Director General` | CEO / Director General | `aprobar:pago_internacional` (de `Acme Bank API`) |

3. Para cada rol, ir a la pestaña **Permissions → Add Permissions**, elegir **Acme Bank API** y marcar el scope correspondiente.

---

## 6. Crear los usuarios de prueba

1. **User Management → Users → + Create User**.
2. Crear **dos usuarios**:

| Email sugerido | Contraseña | Connection |
|---|---|---|
| `tesorero@acmebank.demo` | (una segura, la vas a usar para login) | `Username-Password-Authentication` |
| `dg@acmebank.demo` | (una segura) | `Username-Password-Authentication` |

> ℹ️ Puedes usar emails reales si quieres probar recovery flows; no es necesario.

---

## 7. Asignar roles a los usuarios

1. Abrir el usuario `tesorero@acmebank.demo`.
2. Pestaña **Roles → Assign Roles → Tesorero → Assign**.
3. Abrir el usuario `dg@acmebank.demo`.
4. Pestaña **Roles → Assign Roles → Director General → Assign**.

📋 **Apunta:**
- `AUTH0_DG_USER_ID` → el `user_id` del DG (formato: `auth0|xxxxxxxxxxxxxxxxxxxx`). Lo ves en la URL al abrir el usuario, o en el detalle.

---

## 8. Enrollar al Director General en Guardian Push

Este paso es crítico: sin enrollment, el push no puede salir.

1. Cerrar sesión del dashboard (o usar ventana incógnito).
2. Abrir `http://localhost:3000` (el portal del tesorero corriendo) **antes** o usar cualquier app que use este tenant.

   > 💡 Alternativa más rápida si el portal no está corriendo aún: usar el link universal de Auth0: `https://<tu-tenant>.auth0.com/login` con un cliente cualquiera.

3. Loguearte como `dg@acmebank.demo`.
4. Auth0 te va a pedir configurar MFA la primera vez.
5. Elegir **Push notification with Auth0 Guardian**.
6. Escanear el QR con la app **Auth0 Guardian** del celular.
7. **Guardar los recovery codes** en un lugar seguro.
8. Verificar el enrollment haciendo login una vez más y confirmando la notificación push.

### Confirmar el enrollment en el dashboard

1. Abrir el usuario `dg@acmebank.demo`.
2. Pestaña **Details** → scroll a **Multi-Factor Authentication**.
3. Debes ver un factor **push** enrolado.

> 🧪 Puedes verificar también con una llamada manual al Management API:
> ```bash
> curl -H "Authorization: Bearer <M2M_TOKEN>" \
>   "https://<tu-tenant>/api/v2/users/<AUTH0_DG_USER_ID>/enrollments"
> ```
> La respuesta debe incluir un objeto con `auth_method: "push"` y un `id` con formato `push|dev_XXXXX`.

---

## 9. (Opcional) Action para inyectar el rol como custom claim

El código de la demo (`ChatAgent.jsx`, `Dashboard.jsx`) lee un claim custom `https://acmebank.demo/roles` para decidir qué UI mostrar. Si no añades este claim, la app no se rompe — sigue funcionando con scopes — pero la UI no va a saber si el usuario es Tesorero o DG para mostrar pistas.

Para añadirlo:

1. **Actions → Library → + Build Custom**.
2. **Name:** `Add Roles to Tokens`
3. **Trigger:** `Login / Post Login`
4. **Runtime:** `Node 22`
5. Pegar este código:

```javascript
exports.onExecutePostLogin = async (event, api) => {
  const namespace = "https://acmebank.demo/";
  const roles = (event.authorization?.roles) || [];
  api.idToken.setCustomClaim(`${namespace}roles`, roles);
  api.accessToken.setCustomClaim(`${namespace}roles`, roles);
};
```

6. **Deploy**.
7. **Actions → Triggers → post-login → arrastrar la action al flow → Apply**.

---

## 10. Resumen de valores capturados

Debes tener anotados ahora:

```
# del paso 1
AUDIENCE                  = https://api.acmebank.demo/pagos

# del paso 2
VITE_AUTH0_DOMAIN         = <tu-tenant>.auth0.com
VITE_AUTH0_CLIENT_ID      = <SPA client id>
VITE_AUTH0_AUDIENCE       = https://api.acmebank.demo/pagos   (mismo que AUDIENCE)

# también del paso 2 (para el API)
ISSUER_BASE_URL           = https://<tu-tenant>.auth0.com

# del paso 3
AUTH0_MGMT_DOMAIN         = <tu-tenant>.auth0.com  (sin https://)
AUTH0_MGMT_CLIENT_ID      = <M2M client id>
AUTH0_MGMT_CLIENT_SECRET  = <M2M client secret>

# del paso 7
AUTH0_DG_USER_ID          = auth0|xxxxxxxxxxxxxxxxxxxx
```

Con esto, ya puedes pasar a [docs/SETUP.md](SETUP.md) para configurar el código.

---

## 🧪 Verificación rápida

Antes de continuar, confirma que:

- [ ] Haces login como tesorero y el access token incluye `scope: iniciar:pago_internacional` y `amr: ['mfa']`.
- [ ] Haces login como DG y el access token incluye `scope: aprobar:pago_internacional` y `amr: ['mfa']`.
- [ ] El DG tiene un factor Guardian push enrolado (visible en su perfil).

Para inspeccionar un token, pégalo en [jwt.io](https://jwt.io).
