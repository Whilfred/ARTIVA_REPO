// admin_panel/src/pages/MessagesPage.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import UserOrdersModal from '../components/UserOrdersModal';
import { io } from 'socket.io-client';
import {
  registerServiceWorker,
  requestPermissionAndSubscribe,
  unsubscribePush,
} from '../services/pushService';
import './MessagesPage.css';

function MessagesPage() {
  const [conversations, setConversations] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loadingConv, setLoadingConv] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  
  // Infos client (CRM)
  const [userOrders, setUserOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);

  // Gestion de la recherche d'un nouvel utilisateur
  const [showNewMessageModal, setShowNewMessageModal] = useState(false);
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // État push
  const [pushPermission, setPushPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushActivating, setPushActivating] = useState(false);

  const adminToken = localStorage.getItem('adminToken');
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const prevMessagesLengthRef = useRef(0);

  const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, '');

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // =============================================================================
  // Vérifier si un abonnement push existe déjà dans le navigateur
  // =============================================================================
  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        setPushSubscribed(!!sub);
      } catch (e) {
        console.warn('Vérif abonnement push:', e);
      }
    })();
  }, []);

  // =============================================================================
  // Charger les conversations (silencieux)
  // =============================================================================
  const fetchConversations = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/messages/conversations`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const newConvs = res.data.conversations || [];
      setConversations((prev) => (JSON.stringify(prev) !== JSON.stringify(newConvs) ? newConvs : prev));
    } catch (err) {
      console.error('Erreur conversations:', err);
    }
  }, [adminToken]);

  // =============================================================================
  // Charger les messages
  // =============================================================================
  const fetchMessages = useCallback(async (userId, isPolling = false) => {
    if (!userId || !adminToken) return;
    if (!isPolling) setLoadingMsgs(true);
    
    try {
      const res = await axios.get(`${API_BASE_URL}/messages/${userId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const newMsgs = res.data.messages || [];
      setMessages(newMsgs);
      setError('');
      
      const unread = newMsgs.filter((m) => m.sender_type === 'client' && !m.is_read);
      if (unread.length > 0) markClientMessagesAsRead(unread);
    } catch (err) {
      console.error('Erreur messages:', err);
      if (!isPolling) setError(err.response?.data?.message || 'Erreur chargement messages.');
    } finally {
      if (!isPolling) setLoadingMsgs(false);
    }
  }, [adminToken]);

  // =============================================================================
  // Charger les commandes (pour la fiche client)
  // =============================================================================
  useEffect(() => {
    if (!selectedUserId || !adminToken) return;
    setLoadingOrders(true);
    axios.get(`${API_BASE_URL}/orders/admin/all?user_id=${selectedUserId}&limit=5`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    .then(res => {
      const orders = res.data.orders || res.data || [];
      setUserOrders(Array.isArray(orders) ? orders : []);
    })
    .catch(err => console.error('Erreur commandes:', err))
    .finally(() => setLoadingOrders(false));
  }, [selectedUserId, adminToken]);

  const markClientMessagesAsRead = async (unreadMessages) => {
    if (!adminToken) return;
    for (const msg of unreadMessages) {
      try {
        await axios.patch(`${API_BASE_URL}/messages/${msg.id}/read`, {}, { headers: { Authorization: `Bearer ${adminToken}` } });
      } catch (err) {}
    }
  };

  useEffect(() => {
    if (!adminToken) { navigate('/login'); return; }
    fetchConversations().finally(() => setLoadingConv(false));
    const interval = setInterval(fetchConversations, 10000);
    return () => clearInterval(interval);
  }, [fetchConversations, adminToken, navigate]);

  useEffect(() => {
    if (selectedUserId) {
      prevMessagesLengthRef.current = 0;
      fetchMessages(selectedUserId, false);
      const interval = setInterval(() => fetchMessages(selectedUserId, true), 5000);
      return () => clearInterval(interval);
    }
  }, [selectedUserId, fetchMessages]);

  useEffect(() => {
    if (messages.length > prevMessagesLengthRef.current && prevMessagesLengthRef.current !== 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages.length]);

  // =============================================================================
  // Socket.IO (temps réel)
  // =============================================================================
  const selectedUserIdRef = useRef(selectedUserId);
  useEffect(() => { selectedUserIdRef.current = selectedUserId; }, [selectedUserId]);

  useEffect(() => {
    if (!adminToken) return;

    let adminId = null;
    try {
      const adminUser = JSON.parse(localStorage.getItem('adminUser') || '{}');
      adminId = adminUser.id || null;
    } catch (e) {
      console.error('adminUser invalide dans localStorage');
    }

    if (!adminId) {
      console.warn('adminId introuvable, Socket.IO désactivé');
      return;
    }

    const socket = io(SOCKET_URL, { transports: ['websocket'] });

    socket.on('connect', () => {
      console.log('🔌 Socket.IO connecté:', socket.id);
      socket.emit('admin_connect', adminId);
    });

    socket.on('new_message', (data) => {
      console.log('🔔 Nouveau message en temps réel:', data);

      setConversations((prev) => {
        const exists = prev.find((c) => c.user_id === data.userId);
        const nowIso = new Date().toISOString();
        if (exists) {
          return prev.map((c) =>
            c.user_id === data.userId
              ? {
                  ...c,
                  last_message: data.body,
                  last_message_at: nowIso,
                  unread_count: (c.unread_count || 0) + 1,
                }
              : c
          );
        }
        return [
          {
            user_id: data.userId,
            name: data.title,
            last_message: data.body,
            last_message_at: nowIso,
            unread_count: 1,
          },
          ...prev,
        ];
      });

      if (selectedUserIdRef.current === data.userId) {
        fetchMessages(selectedUserIdRef.current, true);
      }
    });

    registerServiceWorker().catch(err => console.error('Erreur SW:', err));

    return () => {
      socket.off('new_message');
      socket.disconnect();
    };
  }, [adminToken]);

  // =============================================================================
  // Activer / réinitialiser les notifications push
  // =============================================================================
  const handleEnablePush = async () => {
    setPushActivating(true);
    try {
      let adminId = null;
      try {
        const adminUser = JSON.parse(localStorage.getItem('adminUser') || '{}');
        adminId = adminUser.id || null;
      } catch (e) {}

      if (!adminId) {
        alert('Admin non identifié.');
        return;
      }

      await registerServiceWorker();

      // Si un abonnement existe déjà, on le supprime d'abord pour repartir propre
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        console.log('Abonnement existant trouvé, suppression avant ré-abonnement...');
        await unsubscribePush();
      }

      const sub = await requestPermissionAndSubscribe(adminId);
      setPushPermission(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
      setPushSubscribed(!!sub);

      if (sub) {
        alert('✅ Notifications activées !');
      } else {
        alert('❌ Impossible d\'activer les notifications (permission refusée ou navigateur non compatible).');
      }
    } catch (err) {
      console.error('Erreur activation push:', err);
      alert('Erreur : ' + err.message);
    } finally {
      setPushActivating(false);
    }
  };

  const handleUnsubscribePush = async () => {
    setPushActivating(true);
    try {
      await unsubscribePush();
      setPushSubscribed(false);
      alert('Notifications désactivées sur cet appareil.');
    } catch (err) {
      console.error('Erreur désabonnement:', err);
      alert('Erreur : ' + err.message);
    } finally {
      setPushActivating(false);
    }
  };

  // =============================================================================
  // Charger tous les utilisateurs (pour la recherche)
  // =============================================================================
  const fetchAllUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/users`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setAllUsers(res.data || []);
    } catch (err) {
      console.error('Erreur chargement utilisateurs:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (showNewMessageModal && allUsers.length === 0) {
      fetchAllUsers();
    }
  }, [showNewMessageModal]);

  // =============================================================================
  // Actions
  // =============================================================================
  const handleSelectUser = (conv) => {
    if (selectedUserId === conv.user_id) return;
    setSelectedUserId(conv.user_id);
    setSelectedUser(conv);
    setMessages([]);
    setUserOrders([]);
  };

  const handleSelectUserFromSearch = (user) => {
    setSelectedUserId(user.id);
    setSelectedUser({
      user_id: user.id,
      name: user.name,
      email: user.email,
      picture: user.picture,
      unread_count: 0
    });
    setMessages([]);
    setUserOrders([]);
    setShowNewMessageModal(false);
    setSearchUserQuery('');
  };

  const handleSend = async () => {
    if (!inputText.trim() || !selectedUserId || sending) return;
    const content = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      const res = await axios.post(`${API_BASE_URL}/messages`, { content, user_id: selectedUserId }, { headers: { Authorization: `Bearer ${adminToken}` } });
      const newMsgs = [...messages, res.data.message];
      setMessages(newMsgs);
      prevMessagesLengthRef.current = newMsgs.length;
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      fetchConversations();
    } catch (err) {
      console.error('Erreur envoi:', err);
      setError(err.response?.data?.message || 'Erreur envoi message.');
      setInputText(content);
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // Filtrage de la recherche utilisateur
  const filteredUsers = allUsers.filter(u => 
    u.name?.toLowerCase().includes(searchUserQuery.toLowerCase()) || 
    u.email?.toLowerCase().includes(searchUserQuery.toLowerCase())
  );

  // =============================================================================
  // Calculs infos commandes
  // =============================================================================
  const getOrderAmount = (o) => Number(o.total_amount || o.total || o.amount || o.total_price || 0);
  const validOrders = userOrders.filter(o => !['cancelled', 'refunded', 'failed'].includes(o.status));
  const totalSpent = validOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);
  const validOrdersCount = validOrders.length;
  const lastOrderDate = userOrders.length > 0 ? new Date(userOrders[0].createdAt || userOrders[0].created_at).toLocaleDateString('fr-FR') : '-';
  const panierMoyen = validOrdersCount > 0 ? Math.round(totalSpent / validOrdersCount) : 0;

  const formatTime = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  
  const formatDate = (d) => {
    if (!d) return '';
    const date = new Date(d);
    return date.toDateString() === new Date().toDateString() ? formatTime(d) : date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  };

  // Formatage des dates pour les séparateurs
  const getDateSeparatorLabel = (dateStr) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
    if (date.toDateString() === yesterday.toDateString()) return "Hier";
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <div className="messages-page">
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <h1 style={{ margin: 0 }}>Messagerie</h1>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Bouton activer / réinitialiser */}
          <button
            onClick={handleEnablePush}
            disabled={pushActivating}
            style={{
              padding: '8px 16px',
              background: '#FF6A00',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              cursor: pushActivating ? 'not-allowed' : 'pointer',
              fontWeight: 'bold',
              fontSize: '13px',
              opacity: pushActivating ? 0.6 : 1,
            }}
          >
            {pushActivating
              ? '⏳ Traitement...'
              : pushSubscribed
              ? '🔄 Réinitialiser les notifications'
              : '🔔 Activer les notifications'}
          </button>

          {/* Bouton désabonner si abonné */}
          {pushSubscribed && (
            <button
              onClick={handleUnsubscribePush}
              disabled={pushActivating}
              style={{
                padding: '8px 16px',
                background: '#e2e8f0',
                color: '#1a202c',
                border: 'none',
                borderRadius: '8px',
                cursor: pushActivating ? 'not-allowed' : 'pointer',
                fontWeight: 'bold',
                fontSize: '13px',
              }}
            >
              🚫 Se désabonner
            </button>
          )}

          {/* Statut */}
          {pushSubscribed && pushPermission === 'granted' && (
            <span style={{ fontSize: '13px', color: '#22c55e', fontWeight: '600' }}>
              ✅ Notifications activées
            </span>
          )}
        </div>
      </div>

      <Link to="/dashboard" className="back-link">← Retour au Tableau de Bord</Link>
      {error && <p className="error-message">{error}</p>}

      <div className="messages-layout">
        
        {/* ============ COLONNE 1 : CONVERSATIONS ============ */}
        <div className={`conversations-panel ${isMobile && selectedUserId ? 'mobile-hidden' : ''}`}>
          <div className="conversations-header">
            <h2>Conversations</h2>
            <span className="conv-count">{conversations.length}</span>
          </div>
          
          <div style={{ padding: '0 16px 12px' }}>
            <button 
              onClick={() => setShowNewMessageModal(true)}
              style={{ width: '100%', padding: '10px', background: '#FF6A00', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              + Nouveau message
            </button>
          </div>

          {loadingConv ? <p className="loading-text">Chargement...</p> : conversations.length === 0 ? <p className="empty-text">Aucune conversation.</p> : (
            <div className="conversations-list">
              {conversations.map((conv) => (
                <div key={conv.user_id} className={`conversation-item ${selectedUserId === conv.user_id ? 'active' : ''}`} onClick={() => handleSelectUser(conv)}>
                  <div className="conv-avatar">{conv.picture ? <img src={conv.picture} alt="" /> : <span>{(conv.name || 'U')[0].toUpperCase()}</span>}</div>
                  <div className="conv-info">
                    <div className="conv-name-row"><span className="conv-name">{conv.name}</span><span className="conv-time">{formatDate(conv.last_message_at)}</span></div>
                    <div className="conv-preview">{conv.last_message || '-'}</div>
                  </div>
                  {conv.unread_count > 0 && <span className="conv-badge">{conv.unread_count}</span>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ============ COLONNE 2 : DISCUSSION ============ */}
        <div className={`discussion-panel ${isMobile && !selectedUserId ? 'mobile-hidden' : ''}`}>
          {!selectedUserId ? (
            <div className="no-conversation"><p>👈 Sélectionnez une conversation ou créez-en une nouvelle</p></div>
          ) : (
            <>
              <div className="discussion-header">
                {isMobile && (
                  <button onClick={() => setSelectedUserId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', marginRight: 10, padding: 0, fontSize: '1.2rem' }}>
                    ←
                  </button>
                )}
                <div className="disc-avatar">{selectedUser?.picture ? <img src={selectedUser.picture} alt="" /> : <span>{(selectedUser?.name || 'U')[0].toUpperCase()}</span>}</div>
                <div>
                  <div className="disc-name">{selectedUser?.name}</div>
                  <div className="disc-email">{selectedUser?.email}</div>
                </div>
              </div>

              <div className="discussion-messages">
                {loadingMsgs && messages.length === 0 ? <p className="loading-text">Chargement...</p> : messages.length === 0 ? <p className="empty-text">Aucun message. Envoyez le premier !</p> : (
                  messages.map((msg, index) => {
                    const date = new Date(msg.created_at);
                    let showSeparator = false;
                    
                    if (index === 0) {
                      showSeparator = true;
                    } else {
                      const prevDate = new Date(messages[index - 1].created_at);
                      if (date.toDateString() !== prevDate.toDateString()) {
                        showSeparator = true;
                      }
                    }

                    return (
                      <React.Fragment key={msg.id}>
                        {showSeparator && (
                          <div style={{ textAlign: 'center', margin: '16px 0' }}>
                            <span style={{ 
                              backgroundColor: 'rgba(150,150,150,0.15)', 
                              padding: '4px 12px', 
                              borderRadius: '12px', 
                              fontSize: '12px', 
                              fontWeight: '600', 
                              color: '#64748b' 
                            }}>
                              {getDateSeparatorLabel(msg.created_at)}
                            </span>
                          </div>
                        )}
                        <div className={`msg-row ${msg.sender_type === 'admin' ? 'msg-admin' : 'msg-client'}`}>
                          <div className="msg-bubble">
                            <div className="msg-content">{msg.content}</div>
                            <div className="msg-time">{formatTime(msg.created_at)}</div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="discussion-input">
                <textarea value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyDown={handleKeyPress} placeholder="Écrivez votre message..." rows={2} maxLength={1000} />
                <button className="send-btn" onClick={handleSend} disabled={!inputText.trim() || sending}>{sending ? '...' : 'Envoyer'}</button>
              </div>
            </>
          )}
        </div>

        {/* ============ COLONNE 3 : INFOS COMMANDES ============ */}
        {selectedUserId && (
          <div className="customer-info-panel">
            <div className="customer-info-header">
              <div className="customer-avatar-large">
                {selectedUser?.picture ? <img src={selectedUser.picture} alt="" /> : <span>{(selectedUser?.name || 'U')[0].toUpperCase()}</span>}
              </div>
              <h3 className="customer-name">{selectedUser?.name}</h3>
              <p className="customer-email">{selectedUser?.email}</p>
            </div>

            <div className="customer-stats">
              <div className="stat-box">
                <div className="stat-label">Total dépensé</div>
                <div className="stat-value">{totalSpent.toLocaleString('fr-FR')} F</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Commandes</div>
                <div className="stat-value">{validOrdersCount}</div>
                <div className="stat-sub">Dernière le {lastOrderDate}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Panier moyen</div>
                <div className="stat-value">{panierMoyen.toLocaleString('fr-FR')} F</div>
              </div>
            </div>

            <div className="customer-actions" style={{ marginTop: 'auto', paddingTop: '15px' }}>
              <button onClick={() => setIsOrdersModalOpen(true)} className="btn-link" style={{ border: 'none', cursor: 'pointer', width: '100%', fontFamily: 'inherit' }}>
                Voir toutes ses commandes
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL NOUVEAU MESSAGE */}
      {showNewMessageModal && (
        <div className="modal-overlay" onClick={() => setShowNewMessageModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0 }}>Contacter un utilisateur</h2>
              <button onClick={() => setShowNewMessageModal(false)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
            </div>
            
            <input 
              type="text" 
              placeholder="Rechercher par nom ou email..." 
              value={searchUserQuery}
              onChange={e => setSearchUserQuery(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', marginBottom: '15px', boxSizing: 'border-box' }}
            />

            {loadingUsers ? (
              <p style={{ textAlign: 'center', color: '#64748b' }}>Chargement des utilisateurs...</p>
            ) : filteredUsers.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#64748b' }}>Aucun utilisateur trouvé.</p>
            ) : (
              <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {filteredUsers.map(u => (
                  <div 
                    key={u.id} 
                    onClick={() => handleSelectUserFromSearch(u)}
                    style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', border: '1px solid #e2e8f0', borderRadius: '8px', cursor: 'pointer', background: '#f8fafc' }}
                  >
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#FF6A00', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                      {(u.name || 'U')[0].toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: 'bold', color: '#1a202c' }}>{u.name}</div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{u.email}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <UserOrdersModal 
        isOpen={isOrdersModalOpen} 
        onClose={() => setIsOrdersModalOpen(false)} 
        userId={selectedUserId} 
        userName={selectedUser?.name} 
      />
    </div>
  );
}

export default MessagesPage;
