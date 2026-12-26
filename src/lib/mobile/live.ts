// Birden çok Next.js giriş noktası tek Node sürecindeki aynı bekleyicileri kullanır.
// Etkinlikler kalıcı olarak zaten SQLite'dadır. Burada içerik veya cihaz anahtarı tutulmaz.
type Waiter = { userId: string; finish: (changed: boolean) => void };
const state = globalThis as typeof globalThis & { __mobileConnections?: Map<string, Waiter> };
const connections = state.__mobileConnections ??= new Map<string, Waiter>();

export function signalLive(userIds: string[]) {
  if (!connections.size) return;
  const targets = new Set(userIds);
  for (const waiter of connections.values()) {
    if (targets.has(waiter.userId)) waiter.finish(true);
  }
}

export function waitForActivity(sessionId: string, userId: string, signal: AbortSignal, timeout = 50_000) {
  connections.get(sessionId)?.finish(false);
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    function cancel() { finish(false); }
    function finish(changed: boolean) {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      connections.delete(sessionId);
      resolve(changed);
    }
    const timer = setTimeout(cancel, timeout);
    connections.set(sessionId, { userId, finish });
    signal.addEventListener("abort", cancel, { once: true });
  });
}
