import { handleAuth, handleLogin } from '@auth0/nextjs-auth0';

export default handleAuth({
  login: handleLogin({
    authorizationParams: {
      organization: process.env.AUTH0_ORGANIZATION_ID,
      audience: 'https://api.securehealth.com', // CRÍTICO: Para obtener un token JWT válido
      scope: 'openid profile email read:patients read:records write:records read:billing'
    }
  })
});
