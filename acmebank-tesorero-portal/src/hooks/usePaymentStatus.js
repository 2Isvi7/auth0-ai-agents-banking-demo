import { useState, useEffect } from 'react';

const API = 'http://localhost:3001';

export function usePaymentStatus(paymentId) {
  const [estado, setEstado] = useState('pendiente_dg');
  const [pago, setPago] = useState(null);

  useEffect(() => {
    if (!paymentId) return;

    const es = new EventSource(`${API}/api/pagos/${paymentId}/estados`);

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        setEstado(data.estado);
        if (data.pago) setPago(data.pago);
      } catch (_) {}
    };

    es.onerror = () => es.close();

    return () => es.close();
  }, [paymentId]);

  return { estado, pago };
}
