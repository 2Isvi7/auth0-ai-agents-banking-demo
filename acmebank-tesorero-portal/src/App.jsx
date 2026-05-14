import { useAuth0, Auth0Provider } from '@auth0/auth0-react';
import { Routes, Route, useNavigate } from 'react-router-dom';

import LoginScreen from './components/LoginScreen';
import Dashboard from './components/Dashboard';
import ChatAgent from './components/ChatAgent';
import PaymentApproval from './components/PaymentApproval';
import DGApproval from './components/DGApproval';
import AuditTrail from './components/AuditTrail';

// Auth0Provider needs to be inside BrowserRouter to use useNavigate for onRedirectCallback
function Auth0ProviderWithNavigate({ children }) {
  const navigate = useNavigate();

  const onRedirectCallback = (appState) => {
    navigate(appState?.returnTo || window.location.pathname);
  };

  return (
    <Auth0Provider
      domain={import.meta.env.VITE_AUTH0_DOMAIN}
      clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: import.meta.env.VITE_AUTH0_AUDIENCE,
        scope: 'openid profile email iniciar:pago_internacional',
      }}
      onRedirectCallback={onRedirectCallback}
    >
      {children}
    </Auth0Provider>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();

  if (isLoading) return <LoadingScreen text="Verificando sesión..." />;
  if (!isAuthenticated) {
    loginWithRedirect();
    return null;
  }
  return children;
}

function LoadingScreen({ text = 'Iniciando Acme Bank...' }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', fontFamily: "'Segoe UI', system-ui, sans-serif", background: '#1A1A2E' }}>
      <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.7)' }}>
        <div style={{ fontSize: '32px', marginBottom: '12px' }}>🏦</div>
        <p style={{ fontSize: '14px', margin: 0 }}>{text}</p>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { isAuthenticated, isLoading } = useAuth0();
  if (isLoading) return <LoadingScreen />;

  return (
    <Routes>
      <Route path="/" element={isAuthenticated ? <Dashboard /> : <LoginScreen />} />
      <Route path="/agente" element={<ProtectedRoute><ChatAgent /></ProtectedRoute>} />
      <Route path="/historial" element={<ProtectedRoute><AuditTrail /></ProtectedRoute>} />
      <Route path="/pago-pendiente" element={<ProtectedRoute><PaymentApproval /></ProtectedRoute>} />
      <Route path="/dg-aprobacion" element={<DGApproval />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Auth0ProviderWithNavigate>
      <AppRoutes />
    </Auth0ProviderWithNavigate>
  );
}
