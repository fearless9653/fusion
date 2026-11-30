import { registerSW } from 'virtual:pwa-register'
import { hasInMemorySessionPhotos } from '@/app/sessionPhotos'

/** How often to ask the browser to re-check for a new service worker (ms). */
const SW_UPDATE_INTERVAL_MS = 60 * 60 * 1000

export function registerPwa(): void {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (!hasInMemorySessionPhotos()) {
        void updateSW()
      }
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return

      const checkForUpdate = (): void => {
        void registration.update()
      }

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate()
      })

      window.setInterval(checkForUpdate, SW_UPDATE_INTERVAL_MS)
    },
  })
}
