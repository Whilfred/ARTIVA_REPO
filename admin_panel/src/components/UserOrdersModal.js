// admin_panel/src/components/UserOrdersModal.js
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

function UserOrdersModal({ isOpen, onClose, userId, userName }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const adminToken = localStorage.getItem('adminToken');

  useEffect(() => {
    if (isOpen && userId) {
      setLoading(true);
      axios.get(`${API_BASE_URL}/orders/admin/all?user_id=${userId}&limit=50`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      .then(res => setOrders(res.data.orders || res.data || []))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
    }
  }, [isOpen, userId, adminToken]);

  if (!isOpen) return null;

  const getAmount = (o) => Number(o.total_amount || o.total || o.amount || o.total_price || 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content orders-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', maxHeight: '80vh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0 }}>Commandes de {userName}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: '#64748b' }}>Chargement...</p>
        ) : orders.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#64748b' }}>Aucune commande trouvée.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {orders.map(order => (
              <div key={order.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', color: '#1a202c' }}>{order.order_number || `#${order.id}`}</strong>
                  <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {new Date(order.createdAt || order.created_at).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ display: 'block', color: '#FF6A00' }}>{getAmount(order).toLocaleString('fr-FR')} F</strong>
                  <span style={{ 
                    fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase',
                    color: ['delivered','completed','paid'].includes(order.status) ? '#16a34a' : 
                           ['cancelled','refunded','failed'].includes(order.status) ? '#dc2626' : '#ea580c'
                  }}>{order.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default UserOrdersModal;
