import { invoke, isTauri } from '@tauri-apps/api/core';
import { Capacitor } from '@capacitor/core';
import { done, offset, tasksOn, type Data } from './model';

export const desktop = isTauri;
export const tap = () => { if (typeof navigator.vibrate === 'function') navigator.vibrate(10); };
export async function requestReminders() {
  if (desktop()) {
    const notifications = await import('@tauri-apps/plugin-notification');
    return await notifications.isPermissionGranted() || await notifications.requestPermission() === 'granted';
  }
  if (Capacitor.getPlatform() === 'android') {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  }
  return 'Notification' in window && await Notification.requestPermission() === 'granted';
}
type Reminder = { id: string; body: string; at: number; route: string };
function timeline(data: Data, today: string, days: number) {
  const queue: Reminder[] = [];
  const add = (tag: string, day: string, time: string, body: string, route = '/') => {
    if (!time) return;
    const at = +new Date(day + 'T' + time + ':00');
    if (!Number.isFinite(at)) return;
    queue.push({ id: [tag, day, time].join('-'), body, at, route });
  };
  for (let i = 0; i < days; i++) {
    const day = offset(today, i);
    add('morning', day, data.settings.morning, 'Plan your day.');
    add('evening', day, data.settings.evening, 'Take a moment to close your day.', '/review');
    if (!data.days[day]?.photo) add('photo', day, data.settings.photoReminder, 'Take a moment for today’s photo.');
    for (const task of tasksOn(data, day)) if (task.remind && task.time && !done(data, day, task.id)) add(task.id, day, task.time, task.title);
  }
  return queue;
}
const androidId = (input: string) => {
  let hash = 2166136261;
  for (const character of input) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0) % 2147483646 + 1;
};
let androidSync = Promise.resolve();
export async function syncNotifications(data: Data, today: string) {
  if (desktop()) {
    const now = Date.now();
    const reminders = timeline(data, today, 14).filter(reminder => reminder.at > now - 90_000);
    await invoke('set_reminders', { reminders });
    return;
  }
  if (Capacitor.getPlatform() === 'android') {
    androidSync = androidSync.catch(() => {}).then(async () => {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      const queue = timeline(data, today, 14).filter(item => item.at > Date.now()).sort((a, b) => a.at - b.at).slice(0, 90);
      const planned = queue.map(item => ({
        id: androidId(item.id + item.body), title: 'Daybook', body: item.body,
        channelId: 'journal-reminders', schedule: { at: new Date(item.at) },
      }));
      const pending = (await LocalNotifications.getPending()).notifications;
      const stale = pending.filter(item => !planned.some(next => next.id === item.id));
      if (stale.length) await LocalNotifications.cancel({ notifications: stale.map(({ id }) => ({ id })) });
      const additions = planned.filter(item => !pending.some(previous => previous.id === item.id));
      if (!additions.length) return;
      await LocalNotifications.createChannel({ id: 'journal-reminders', name: 'Journal reminders', importance: 3 }).catch(() => {});
      await LocalNotifications.schedule({ notifications: additions });
    });
    return androidSync;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const worker = await navigator.serviceWorker?.getRegistration();
  if (!worker) return;
  const now = Date.now();
  for (const item of timeline(data, today, 1)) {
    if (item.at > now || now - item.at > 90_000 || sessionStorage.getItem(item.id)) continue;
    await worker.showNotification('Daybook', { body: item.body, icon: new URL('../icon-192.png', location.href).href, tag: item.id });
    sessionStorage.setItem(item.id, '1');
  }
}
const credentialKey = 'daybook-device-credential';
const challenge = () => crypto.getRandomValues(new Uint8Array(32));
export async function enrollLock() {
  if (!window.PublicKeyCredential || !await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) {
    throw new Error('This device does not expose a platform authenticator to Daybook.');
  }
  const result = await navigator.credentials.create({
    publicKey: {
      challenge: challenge(), rp: { name: 'Daybook' },
      user: { id: challenge(), name: 'daybook-local', displayName: 'Daybook journal' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
      attestation: 'none', timeout: 60_000,
    },
  }) as PublicKeyCredential | null;
  if (!result) throw new Error('Device lock setup was cancelled.');
  localStorage.setItem(credentialKey, btoa(String.fromCharCode(...new Uint8Array(result.rawId))));
}
export async function unlock() {
  const raw = localStorage.getItem(credentialKey);
  if (!raw) throw new Error('The saved device credential is unavailable.');
  const id = Uint8Array.from(atob(raw), char => char.charCodeAt(0));
  const nonce = challenge();
  const result = await navigator.credentials.get({
    publicKey: { challenge: nonce, allowCredentials: [{ id, type: 'public-key' }], userVerification: 'required', timeout: 60_000 },
  }) as PublicKeyCredential | null;
  if (!result) return false;
  const response = result.response as AuthenticatorAssertionResponse;
  const client = JSON.parse(new TextDecoder().decode(response.clientDataJSON)) as { challenge: string; origin: string; type: string };
  const expected = btoa(String.fromCharCode(...nonce)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return btoa(String.fromCharCode(...new Uint8Array(result.rawId))) === raw &&
    client.origin === location.origin && client.challenge === expected && client.type === 'webauthn.get' &&
    Boolean(new Uint8Array(response.authenticatorData)[32] & 4);
}

