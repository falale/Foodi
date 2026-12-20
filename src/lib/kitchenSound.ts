/**
 * Module d'alertes sonores Cuisine KDS (Web Audio API).
 * - Zéro fichier audio externe (fonctionne 100 % hors-ligne / 2G).
 * - Carillon harmonique clair de cuisine (« Ding-Dong ») + mode double alerte.
 * - Préférence mémorisée par restaurant dans localStorage.
 */

const SOUND_PREF_KEY = 'foodi_kds_sound_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {
      // Ignore si bloqué avant interaction utilisateur
    });
  }
  return sharedAudioCtx;
}

export function getKitchenSoundEnabled(restaurantId?: string): boolean {
  try {
    const key = restaurantId ? `${SOUND_PREF_KEY}_${restaurantId}` : SOUND_PREF_KEY;
    const raw = localStorage.getItem(key);
    if (raw === null) return true; // Activé par défaut
    return raw === '1';
  } catch {
    return true;
  }
}

export function setKitchenSoundEnabled(enabled: boolean, restaurantId?: string): void {
  try {
    const key = restaurantId ? `${SOUND_PREF_KEY}_${restaurantId}` : SOUND_PREF_KEY;
    localStorage.setItem(key, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * Joue une sonnette de cuisine claire et agréable (Ding-Dong 2 notes harmoniques).
 * Retourne true si l'audio a pu être joué, false si bloqué par le navigateur.
 */
export function playKitchenOrderBell(urgent = false): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const now = ctx.currentTime;
    const notes = urgent ? [880, 1174.66, 880, 1174.66] : [880, 1174.66]; // La5 -> Ré6
    const step = urgent ? 0.16 : 0.18;

    notes.forEach((freq, idx) => {
      const start = now + idx * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.45);
    });

    // Vibration discrète sur smartphone Android si supportée
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(urgent ? [120, 70, 120] : [100, 60, 100]);
    }

    return true;
  } catch {
    return false;
  }
}
