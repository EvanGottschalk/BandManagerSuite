'use client';

import { useSyncExternalStore } from 'react';
import { SERVICE_WORKER_IN_DEVELOPMENT, SERVICE_WORKER_ROUTE } from '@config/pwa';

// Browser side of the installable app: service worker registration, the install prompt, and push.

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferredPrompt: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Listen as soon as this module loads (it's imported by the root layout's registrar), because
// browsers fire `beforeinstallprompt` once, early.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // Keep it for our own Install button
    deferredPrompt = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedNow = true;
    emit();
  });
}

export const serviceWorkerEnabled = () => process.env.NODE_ENV === 'production' || SERVICE_WORKER_IN_DEVELOPMENT;

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!serviceWorkerEnabled() || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(SERVICE_WORKER_ROUTE, { scope: '/' });
  } catch (error) {
    console.error('[pwa] service worker registration failed', error);
    return null;
  }
}

export type InstallState = 'installed' | 'prompt' | 'ios' | 'manual' | 'unavailable';

function installState(): InstallState {
  if (installedNow || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) {
    return 'installed';
  }
  if (!serviceWorkerEnabled()) return 'unavailable';
  if (deferredPrompt) return 'prompt';
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'manual';
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** How the app can be installed on this device ('unavailable' on the server and in development). */
export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, installState, () => 'unavailable');
}

/** Shows the browser's install dialog (only when useInstallState() is 'prompt'). */
export async function promptInstall(): Promise<void> {
  const event = deferredPrompt;
  if (!event) return;
  deferredPrompt = null;
  await event.prompt();
  await event.userChoice.catch(() => null);
  emit();
}

// --- Push -------------------------------------------------------------------------------------

export type PushSupport = 'unsupported' | 'denied' | 'default' | 'granted';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = `${base64Url}${'='.repeat((4 - (base64Url.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function readyRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  return existing ?? (await registerServiceWorker());
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() === 'unsupported') return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Asks permission and subscribes this browser. Returns the subscription as JSON, or null. */
export async function subscribePush(vapidKey: string): Promise<PushSubscriptionJSON | null> {
  if (pushSupport() === 'unsupported') return null;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  const registration = await readyRegistration();
  if (!registration) return null;
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
  return subscription.toJSON();
}

/** Unsubscribes this browser. Returns the endpoint it had, so the server can forget it. */
export async function unsubscribePush(): Promise<string | null> {
  const subscription = await currentPushSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => false);
  return endpoint;
}
