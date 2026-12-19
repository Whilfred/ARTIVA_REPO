// admin_panel/src/services/pushService.js
import { API_BASE_URL } from '../config';

// Convertit une clé VAPID base64 en Uint8Array (requis par pushManager)
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Enregistre le Service Worker
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.warn('Service Worker non supporté');
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    console.log('Service Worker enregistré:', registration.scope);
    return registration;
  } catch (err) {
    console.error('Erreur enregistrement SW:', err);
    return null;
  }
}

// Abonne l'admin aux notifications push (sans demander la permission)
// ⚠️ La permission doit avoir été demandée AVANT via requestPermissionAndSubscribe()
export async function subscribeToPush(adminId) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn('Push non supporté par ce navigateur');
    return null;
  }

  // 1. Vérifier la permission SANS la demander
  if (Notification.permission === 'denied') {
    console.warn('Permission notifications refusée (denied)');
    return null;
  }

  if (Notification.permission === 'default') {
    console.warn('Permission notifications non accordée (default) — demande un clic utilisateur');
    return null;
  }

  // 2. Attendre que le SW soit prêt
  const registration = await navigator.serviceWorker.ready;

  // 3. Récupérer la clé publique VAPID depuis le backend
  let publicKey;
  try {
    const res = await fetch(`${API_BASE_URL}/push/vapid-public-key`);
    const data = await res.json();
    publicKey = data.publicKey;
  } catch (err) {
    console.error('Impossible de récupérer la clé VAPID:', err);
    return null;
  }

  if (!publicKey) {
    console.error('Clé VAPID publique manquante');
    return null;
  }

  // 4. Vérifier si un abonnement existe déjà
  let subscription = await registration.pushManager.getSubscription();

  // 5. Sinon, créer un nouvel abonnement
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
      console.log('Nouvel abonnement push créé');
    } catch (err) {
      console.error('Erreur création abonnement:', err);
      return null;
    }
  } else {
    console.log('Abonnement push existant réutilisé');
  }

  // 6. Envoyer l'abonnement au backend (upsert)
  try {
    await fetch(`${API_BASE_URL}/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId, subscription })
    });
    console.log('Abonnement push enregistré côté backend');
  } catch (err) {
    console.error('Erreur envoi abonnement au backend:', err);
    return null;
  }

  return subscription;
}

// ⚠️ À appeler UNIQUEMENT depuis un clic utilisateur (bouton)
// Demande la permission puis abonne
export async function requestPermissionAndSubscribe(adminId) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    alert('Les notifications push ne sont pas supportées par ce navigateur.');
    return null;
  }

const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    alert('Permission de notifications refusée. Activez-la dans les paramètres du navigateur.');
    return null;
  }

  return await subscribeToPush(adminId);
}

// Désabonne l'admin (supprime l'abonnement navigateur + en base)
export async function unsubscribePush() {
  if (!('serviceWorker' in navigator)) return false;

  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();

    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();

      // Supprimer en base
      try {
        await fetch(`${API_BASE_URL}/push/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint })
        });
      } catch (err) {
        console.error('Erreur suppression backend:', err);
      }
      console.log('Abonnement push supprimé');
    }
    return true;
  } catch (err) {
    console.error('Erreur désabonnement push:', err);
    return false;
  }
}
