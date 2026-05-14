import { getAccessToken, withApiAuthRequired } from '@auth0/nextjs-auth0';

export default withApiAuthRequired(async function gateway(req, res) {
  try {
    const { accessToken } = await getAccessToken(req, res);
    const targetUrl = req.headers['x-target-url']; // La URL real de la API
    
    const options = {
      method: req.method,
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
    };
    if (req.method === 'POST') options.body = JSON.stringify(req.body);

    const response = await fetch(`http://localhost:3001${targetUrl}`, options);
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});
