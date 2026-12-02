/**
 * Cross-tab & immediate client synchronization bus for SmartOnse Document Tracking.
 * Combines BroadcastChannel with a localStorage fallback so open `/track`,
 * `/admin/requests`, `/portal/request`, and Notification Bell tabs reflect
 * database status updates immediately without manual page refresh.
 */

export const DOC_SYNC_CHANNEL = 'smartonse-doc-sync';
const DOC_SYNC_STORAGE_KEY = 'smartonse_doc_sync_event';

export interface DocSyncEventPayload {
  type: 'STATUS_UPDATED' | 'NEW_REQUEST' | 'USER_VERIFIED';
  trackingNumber?: string;
  status?: string;
  timestamp: number;
}

export function broadcastDocSync(payload: Omit<DocSyncEventPayload, 'timestamp'>) {
  if (typeof window === 'undefined') return;
  const fullPayload: DocSyncEventPayload = {
    ...payload,
    timestamp: Date.now(),
  };

  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(DOC_SYNC_CHANNEL);
      ch.postMessage(fullPayload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel restriction in restricted contexts
  }

  try {
    localStorage.setItem(DOC_SYNC_STORAGE_KEY, JSON.stringify(fullPayload));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeDocSync(onEvent: (payload: DocSyncEventPayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let ch: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel(DOC_SYNC_CHANNEL);
      ch.onmessage = (event) => {
        if (event.data && typeof event.data === 'object') {
          onEvent(event.data as DocSyncEventPayload);
        }
      };
    }
  } catch {
    ch = null;
  }

  const handleStorage = (e: StorageEvent) => {
    if (e.key === DOC_SYNC_STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue) as DocSyncEventPayload;
        onEvent(parsed);
      } catch {
        // Ignore malformed payload
      }
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    if (ch) {
      try {
        ch.close();
      } catch {
        // Ignore
      }
    }
    window.removeEventListener('storage', handleStorage);
  };
}
