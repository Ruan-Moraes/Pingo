import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import type { MusicCoexistenceMode, SoundPackId } from '@/entities/app-settings';
import { triggerHaptic } from '@/shared/ui/primitives';
import { engineRate, rankVoices, speakable } from './voice';

const SOUND_ASSETS = {
  beep: require('../../../assets/sounds/beep_short.wav'),
  whistle: require('../../../assets/sounds/work_start_whistle.wav'),
  bell: require('../../../assets/sounds/work_start_bell.wav'),
  soft: require('../../../assets/sounds/work_start_soft.wav'),
  rest: require('../../../assets/sounds/rest_start.wav'),
  transition: require('../../../assets/sounds/transition_chime.wav'),
  complete: require('../../../assets/sounds/workout_complete.wav'),
  droplet: require('../../../assets/sounds/hydration_drop.wav'),
  silentLoop: require('../../../assets/sounds/silent_loop.wav'),
} as const;

export type SoundCueKey = keyof typeof SOUND_ASSETS;

/**
 * How long the music stays lowered after a cue. Longer than the 1 s countdown spacing, so a 3-2-1 keeps the
 * music down once instead of lowering/restoring it around every beep (which delayed beeps and "pumped" the music).
 */
const DUCK_HOLD_MS = 1600;

/**
 * Delay before the workout players are freed after the player screen closes. Long enough for the
 * closing cue (`complete`, ~1 s) to finish, since the screen unmounts right after it starts.
 */
const RELEASE_DELAY_MS = 3000;

export interface OfflineVoiceInfo {
  identifier: string;
  name: string;
  language: string;
  quality: string;
}

class OfflineAudioAndVoiceService {
  private players = new Map<SoundCueKey, AudioPlayer>();
  private backgroundLoopPlayer: AudioPlayer | null = null;
  private duckWatchdog: ReturnType<typeof setTimeout> | null = null;
  private backgroundActive = false;
  /** Last audio mode applied; identical requests skip the native round trip. */
  private appliedModeKey: string | null = null;
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;

  private cancelPendingRelease(): void {
    if (this.releaseTimer) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
  }

  private getOrCreatePlayer(key: SoundCueKey): AudioPlayer | null {
    // A cue played while a release is pending (water logged on the summary) pushes the release back
    // so it can finish. A new workout cancels it in `startBackgroundWorkoutSession`.
    if (this.releaseTimer) this.releaseWorkoutPlayers();
    try {
      let player = this.players.get(key);
      if (!player) {
        player = createAudioPlayer(SOUND_ASSETS[key]);
        this.players.set(key, player);
      }
      return player;
    } catch {
      return null;
    }
  }

  private clearDuckWatchdog(): void {
    if (this.duckWatchdog) {
      clearTimeout(this.duckWatchdog);
      this.duckWatchdog = null;
    }
  }

  /** Creates the players ahead of time so the first cue of a workout plays on time. */
  preload(cues: (SoundCueKey | null | undefined)[]): void {
    // A workout is starting: keep the players even when it runs muted (no background session).
    this.cancelPendingRelease();
    for (const cue of cues) if (cue) this.getOrCreatePlayer(cue);
  }

  /**
   * Configures audio mode and guarantees release of ducking back to `mixWithOthers` (`RN-019`).
   * Skips the native call when the requested mode is already active.
   */
  private async applyAudioSessionMode(
    shouldDuckNow: boolean,
    musicMode: MusicCoexistenceMode,
  ): Promise<void> {
    const interruptionMode = shouldDuckNow && musicMode === 'DUCK' ? 'duckOthers' : 'mixWithOthers';
    const key = `${interruptionMode}|${this.backgroundActive}`;
    if (key === this.appliedModeKey) return;
    this.appliedModeKey = key;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode,
        shouldPlayInBackground: this.backgroundActive,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });
    } catch {
      // Safe no-op in Jest/unsupported env; retry next time.
      this.appliedModeKey = null;
    }
  }

  /**
   * Frees every native player (cues + silent loop) a little after the workout screen closes. Without
   * it the players and their playback/AudioTrack threads lived for the rest of the process. The next
   * workout recreates them through `preload`.
   */
  releaseWorkoutPlayers(delayMs: number = RELEASE_DELAY_MS): void {
    this.cancelPendingRelease();
    this.releaseTimer = setTimeout(() => {
      this.releaseTimer = null;
      if (this.backgroundActive) return; // a new workout is running
      for (const player of this.players.values()) {
        try {
          // `release()` frees the native player (ExoPlayer/AVPlayer) and unregisters it; `remove()` alone
          // only unregisters it and leaves the native player alive until GC.
          player.release();
        } catch {
          // Already released
        }
      }
      this.players.clear();
      if (this.backgroundLoopPlayer) {
        try {
          this.backgroundLoopPlayer.release();
        } catch {
          // Already released
        }
        this.backgroundLoopPlayer = null;
      }
    }, delayMs);
  }

  async startBackgroundWorkoutSession(musicMode: MusicCoexistenceMode): Promise<void> {
    this.cancelPendingRelease();
    this.backgroundActive = true;
    await this.applyAudioSessionMode(false, musicMode);
    try {
      if (!this.backgroundLoopPlayer) {
        this.backgroundLoopPlayer = createAudioPlayer(SOUND_ASSETS.silentLoop);
      }
      this.backgroundLoopPlayer.loop = true;
      this.backgroundLoopPlayer.volume = 0.01;
      this.backgroundLoopPlayer.play();
    } catch {
      // Safe fallback
    }
  }

  async stopBackgroundWorkoutSession(musicMode: MusicCoexistenceMode = 'DUCK'): Promise<void> {
    this.backgroundActive = false;
    this.clearDuckWatchdog();
    try {
      Speech.stop();
    } catch {
      // Ignore
    }
    try {
      if (this.backgroundLoopPlayer) {
        this.backgroundLoopPlayer.pause();
      }
    } catch {
      // Ignore
    }
    await this.applyAudioSessionMode(false, musicMode);
  }

  async playCue(
    cue: SoundCueKey,
    options: {
      volume: number;
      musicMode: MusicCoexistenceMode;
      vibrationEnabled: boolean;
      hapticStyle?: 'light' | 'medium' | 'success' | 'warning';
    },
  ): Promise<void> {
    if (options.vibrationEnabled) {
      triggerHaptic(options.hapticStyle ?? 'medium', true);
    }

    if (options.musicMode === 'VIBRATE_ONLY') {
      return;
    }

    if (options.musicMode === 'DUCK') {
      await this.applyAudioSessionMode(true, options.musicMode);
    }

    const player = this.getOrCreatePlayer(cue);
    if (player) {
      try {
        player.volume = Math.max(0.05, Math.min(1.0, options.volume));
        void player.seekTo(0);
        player.play();
      } catch {
        // Ignore playback error
      }
    }

    if (options.musicMode === 'DUCK') {
      this.clearDuckWatchdog();
      this.duckWatchdog = setTimeout(() => {
        void this.applyAudioSessionMode(false, options.musicMode);
      }, DUCK_HOLD_MS);
    }
  }

  getWorkStartCueForPack(pack: SoundPackId): SoundCueKey | null {
    switch (pack) {
      case 'whistle':
        return 'whistle';
      case 'bell':
        return 'bell';
      case 'soft':
        return 'soft';
      case 'beep':
        return 'beep';
      case 'mute':
        return null;
    }
  }

  private voiceCache: Speech.Voice[] | null = null;

  private async allVoices(): Promise<Speech.Voice[]> {
    if (this.voiceCache && this.voiceCache.length) return this.voiceCache;
    try {
      this.voiceCache = await Speech.getAvailableVoicesAsync();
    } catch {
      this.voiceCache = [];
    }
    return this.voiceCache;
  }

  /** Offline voices for the language, best first (exact locale, enhanced/premium, no novelty voices). */
  async getOfflineVoices(locale?: string): Promise<OfflineVoiceInfo[]> {
    const voices = (await this.allVoices()).filter((v) => (v as unknown as { networkRequired?: boolean }).networkRequired !== true);
    const mapped = voices.map((v) => ({
      identifier: v.identifier,
      name: v.name ?? v.identifier,
      language: v.language,
      quality: String(v.quality ?? 'Default'),
    }));
    return locale ? rankVoices(mapped, locale) : mapped;
  }

  /**
   * Speaks offline instruction with safe ducking & automatic `.wav` fallback (`RF-TRN-012`, `RN-019`).
   */
  async speakInstruction(
    text: string,
    options: {
      language: string;
      voiceIdentifier?: string | null;
      rate: number;
      volume: number;
      musicMode: MusicCoexistenceMode;
      fallbackCue?: SoundCueKey | null;
      vibrationEnabled?: boolean;
    },
  ): Promise<void> {
    if (options.musicMode === 'VIBRATE_ONLY') {
      if (options.vibrationEnabled) triggerHaptic('medium', true);
      return;
    }

    try {
      const voices = await this.getOfflineVoices(options.language);
      // A saved voice that no longer exists (OS update, other device after restore) falls back to the best one.
      const chosen =
        (options.voiceIdentifier && voices.find((v) => v.identifier === options.voiceIdentifier)?.identifier) || voices[0]?.identifier;

      const shouldUseFallback = !chosen && (
        Platform.OS === 'android' ||
        (options.fallbackCue != null && (await this.allVoices()).length === 0)
      );
      if (shouldUseFallback) {
        if (options.fallbackCue) {
          await this.playCue(options.fallbackCue, {
            volume: options.volume,
            musicMode: options.musicMode,
            vibrationEnabled: Boolean(options.vibrationEnabled),
          });
        }
        return;
      }

      if (options.musicMode === 'DUCK') {
        await this.applyAudioSessionMode(true, options.musicMode);
      }

      const restoreAudioFocus = () => {
        this.clearDuckWatchdog();
        void this.applyAudioSessionMode(false, options.musicMode);
      };

      // Safety watchdog (`RN-019`: max 6000ms prevents permanent ducking bug!)
      this.clearDuckWatchdog();
      this.duckWatchdog = setTimeout(restoreAudioFocus, 6_000);

      Speech.stop();
      Speech.speak(speakable(text, options.language), {
        language: options.language,
        voice: chosen,
        rate: engineRate(options.rate, Platform.OS),
        pitch: 1.0,
        volume: Math.max(0.1, Math.min(1.0, options.volume)),
        onDone: restoreAudioFocus,
        onStopped: restoreAudioFocus,
        onError: () => {
          restoreAudioFocus();
          if (options.fallbackCue) {
            void this.playCue(options.fallbackCue, {
              volume: options.volume,
              musicMode: options.musicMode,
              vibrationEnabled: false,
            });
          }
        },
      });
    } catch {
      await this.applyAudioSessionMode(false, options.musicMode);
      if (options.fallbackCue) {
        await this.playCue(options.fallbackCue, {
          volume: options.volume,
          musicMode: options.musicMode,
          vibrationEnabled: false,
        });
      }
    }
  }
}

export const audioEngine = new OfflineAudioAndVoiceService();
