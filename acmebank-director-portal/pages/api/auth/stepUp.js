import { handleLogin } from '@auth0/nextjs-auth0';

export default async function stepUp(req, res) {
  try {
    await handleLogin(req, res, {
      authorizationParams: {
        // Exigimos el segundo factor
        acr_values: 'http://schemas.openid.net/pape/policies/2007/06/multi-factor',
        // Contexto de la Organización B2B
        organization: process.env.AUTH0_ORGANIZATION_ID,
        // Audience de nuestra API Central
        audience: process.env.AUTH0_AUDIENCE || 'https://api.securehealth.com',
        // CRÍTICO: Pedimos los scopes que el Doctor necesita para abrir el expediente
        scope: 'openid profile email read:patients read:records write:records' 
      },
      // Volvemos a la raíz después del MFA
      returnTo: '/' 
    });
  } catch (error) {
    console.error("Error en Step-Up:", error);
    res.status(error.status || 400).end(error.message);
  }
}
