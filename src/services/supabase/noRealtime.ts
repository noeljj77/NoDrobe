/**
 * Stands in for `@supabase/realtime-js` (see the alias in vite.config.ts). NoDrobe never opens a
 * live channel, and supabase-js would otherwise add its websocket client to the first download.
 * These are the only members supabase-js itself calls. To use Realtime, remove the alias.
 */
export class RealtimeClient {
  setAuth() {
    return Promise.resolve()
  }
  getChannels() {
    return []
  }
  removeChannel() {
    return Promise.resolve('ok')
  }
  removeAllChannels() {
    return Promise.resolve([])
  }
  channel(): never {
    throw new Error('Realtime is left out of this build (see vite.config.ts)')
  }
}
