/**
 * Standort des Nutzers — nur auf ausdrückliche Anforderung.
 *
 * Die Datenschutzerklärung sagt zu: Abfrage nur nach Erlaubnis, Verwendung nur
 * im Browser, **keine Speicherung, keine Übertragung**. Diese Datei ist die
 * Stelle, an der diese Zusage eingehalten wird — deshalb steht der Wert
 * ausschließlich in einer Vue-Referenz und nicht in IndexedDB, localStorage,
 * einer URL oder einem Serveraufruf (docs/PLAN.md 11.2).
 */
export type LocationState = 'idle' | 'asking' | 'granted' | 'denied' | 'unavailable' | 'error'

export interface UserLocation {
  lat: number
  lng: number
  /** Genauigkeit in Metern, wie vom Browser gemeldet. */
  accuracy: number
}

const location = ref<UserLocation | null>(null)
const state = ref<LocationState>('idle')
const message = ref<string | null>(null)

export function useUserLocation() {
  function request() {
    if (!import.meta.client || !('geolocation' in navigator)) {
      state.value = 'unavailable'
      message.value = 'Dieser Browser kann den Standort nicht ermitteln.'
      return
    }

    state.value = 'asking'
    message.value = null

    navigator.geolocation.getCurrentPosition(
      (position) => {
        location.value = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }
        state.value = 'granted'
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          state.value = 'denied'
          message.value = 'Standortfreigabe abgelehnt. Über die Browsereinstellungen änderbar.'
        } else {
          state.value = 'error'
          message.value = 'Standort konnte nicht ermittelt werden.'
        }
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  /** Vergessen — der Wert lag nur im Speicher, es gibt nichts zu löschen. */
  function clear() {
    location.value = null
    state.value = 'idle'
    message.value = null
  }

  return {
    location: readonly(location),
    state: readonly(state),
    message: readonly(message),
    request,
    clear,
  }
}
