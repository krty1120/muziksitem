import { Track } from "../types";

interface AudioCallbacks {
  onTimeUpdate?: (currentSec: number, durationSec: number) => void;
  onEnded?: () => void;
  onError?: (msg: string) => void;
  onLoadingChange?: (loading: boolean) => void;
}

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: {
          height: string;
          width: string;
          videoId?: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

// Tam uzunlukta şarkı (YouTube IFrame API) + yedek ses akışı oynatıcısı
class StudioAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytLoadingPromise: Promise<void> | null = null;
  private ytPollTimer: number | null = null;
  private ytWatchdogTimer: number | null = null;

  private mode: "none" | "yt" | "audio" = "none";
  private volume = 0.7;
  private muted = false;
  private activeTrackId: string | null = null;
  private activeTrack: Track | null = null;
  private isPausedRequested = false;
  private ytCandidates: string[] = [];
  private ytCandidateIdx = 0;
  private ytCache = new Map<string, string[]>();
  private callbacks: AudioCallbacks = {};

  public setCallbacks(cb: AudioCallbacks) {
    this.callbacks = cb;
  }

  private ensureHostElement(): string {
    const id = "sonik-yt-host";
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      // Görünürlük alanı içinde 2x2px olarak tutulur; böylece tarayıcılar oynatmayı askıya almaz
      el.style.position = "fixed";
      el.style.right = "8px";
      el.style.bottom = "82px";
      el.style.width = "2px";
      el.style.height = "2px";
      el.style.opacity = "0.01";
      el.style.pointerEvents = "none";
      el.style.overflow = "hidden";
      el.style.zIndex = "1";
      document.body.appendChild(el);
    }
    return id;
  }

  private loadYouTubeAPI(): Promise<void> {
    if (this.ytReady && this.ytPlayer) return Promise.resolve();
    if (this.ytLoadingPromise) return this.ytLoadingPromise;

    this.ytLoadingPromise = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.ytLoadingPromise = null;
        reject(new Error("YouTube oynatıcı zaman aşımına uğradı."));
      }, 10000);

      const initPlayer = () => {
        if (!window.YT?.Player) return;
        const hostId = this.ensureHostElement();
        this.ytPlayer = new window.YT.Player(hostId, {
          height: "180",
          width: "320",
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              window.clearTimeout(timeout);
              this.ytReady = true;
              this.applyVolumeToYt();
              resolve();
            },
            onStateChange: (ev) => {
              if (this.mode !== "yt") return;
              const state = ev.data;
              if (state === 0) {
                // ENDED
                this.clearYtWatchdog();
                this.stopYtPolling();
                this.callbacks.onEnded?.();
              } else if (state === 1) {
                // PLAYING
                this.clearYtWatchdog();
                this.callbacks.onLoadingChange?.(false);
                this.applyVolumeToYt();
                const curr = this.ytPlayer?.getCurrentTime?.() ?? 0;
                const dur = this.ytPlayer?.getDuration?.() ?? 0;
                if (Number.isFinite(dur) && dur > 0) {
                  this.callbacks.onTimeUpdate?.(curr, dur);
                }
                this.startYtPolling();
              } else if (state === 5 && !this.isPausedRequested) {
                // CUED -> hemen başlat
                this.ytPlayer?.playVideo();
              }
            },
            onError: () => {
              if (this.mode !== "yt") return;
              this.clearYtWatchdog();
              this.tryNextYtOrFallback();
            },
          },
        });
      };

      if (window.YT?.Player) {
        initPlayer();
        return;
      }

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        initPlayer();
      };

      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => {
          window.clearTimeout(timeout);
          this.ytLoadingPromise = null;
          reject(new Error("YouTube IFrame API yüklenemedi."));
        };
        document.head.appendChild(script);
      }
    });

    return this.ytLoadingPromise;
  }

  private applyVolumeToYt() {
    if (!this.ytPlayer || !this.ytReady) return;
    if (this.muted) {
      this.ytPlayer.mute();
    } else {
      this.ytPlayer.unMute();
      this.ytPlayer.setVolume(Math.round(this.volume * 100));
    }
  }

  private startYtWatchdog(trackId: string) {
    this.clearYtWatchdog();
    this.ytWatchdogTimer = window.setTimeout(() => {
      if (this.mode !== "yt" || this.activeTrackId !== trackId || this.isPausedRequested) {
        return;
      }
      const state = this.ytPlayer?.getPlayerState?.();
      if (state !== 1) {
        this.tryNextYtOrFallback();
      }
    }, 6500);
  }

  private clearYtWatchdog() {
    if (this.ytWatchdogTimer !== null) {
      window.clearTimeout(this.ytWatchdogTimer);
      this.ytWatchdogTimer = null;
    }
  }

  private startYtPolling() {
    this.stopYtPolling();
    this.ytPollTimer = window.setInterval(() => {
      if (this.mode !== "yt" || !this.ytPlayer || !this.ytReady) return;
      const curr = this.ytPlayer.getCurrentTime?.() ?? 0;
      const dur = this.ytPlayer.getDuration?.() ?? 0;
      if (Number.isFinite(curr) && Number.isFinite(dur) && dur > 0) {
        this.callbacks.onTimeUpdate?.(curr, dur);
      }
    }, 350);
  }

  private stopYtPolling() {
    if (this.ytPollTimer !== null) {
      window.clearInterval(this.ytPollTimer);
      this.ytPollTimer = null;
    }
  }

  private tryNextYtOrFallback() {
    this.ytCandidateIdx += 1;
    if (
      this.ytCandidateIdx < this.ytCandidates.length &&
      this.ytPlayer &&
      this.ytReady &&
      this.activeTrackId
    ) {
      const nextId = this.ytCandidates[this.ytCandidateIdx];
      this.startYtWatchdog(this.activeTrackId);
      this.ytPlayer.loadVideoById(nextId);
      return;
    }

    this.stopYtPolling();
    this.clearYtWatchdog();
    if (this.activeTrack?.audioUrl) {
      this.playHtmlAudio(this.activeTrack);
    } else {
      this.callbacks.onLoadingChange?.(false);
      this.callbacks.onError?.(
        `"${this.activeTrack?.title ?? "Parça"}" oynatılamadı.`
      );
    }
  }

  public setVolume(vol: number, isMuted = false) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = isMuted;
    if (this.audioEl) {
      this.audioEl.volume = this.muted ? 0 : this.volume;
    }
    this.applyVolumeToYt();
  }

  public seek(sec: number) {
    if (this.mode === "yt" && this.ytPlayer && this.ytReady) {
      this.ytPlayer.seekTo(Math.max(0, sec), true);
      return;
    }
    if (this.mode === "audio" && this.audioEl && Number.isFinite(sec)) {
      const maxDur = Number.isFinite(this.audioEl.duration)
        ? this.audioEl.duration
        : sec;
      this.audioEl.currentTime = Math.max(0, Math.min(sec, maxDur));
    }
  }

  public pause() {
    this.isPausedRequested = true;
    this.clearYtWatchdog();
    this.callbacks.onLoadingChange?.(false);
    if (this.mode === "yt" && this.ytPlayer && this.ytReady) {
      this.ytPlayer.pauseVideo();
      this.stopYtPolling();
    }
    if (this.mode === "audio" && this.audioEl) {
      this.audioEl.pause();
    }
  }

  public stop() {
    this.isPausedRequested = true;
    this.clearYtWatchdog();
    this.stopYtPolling();
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.stopVideo();
      } catch {
        // yoksay
      }
    }
    if (this.audioEl) {
      this.audioEl.onloadedmetadata = null;
      this.audioEl.ontimeupdate = null;
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      this.audioEl.pause();
      this.audioEl.src = "";
      this.audioEl = null;
    }
    this.mode = "none";
    this.activeTrackId = null;
    this.activeTrack = null;
    this.callbacks.onLoadingChange?.(false);
  }

  private playHtmlAudio(track: Track) {
    if (!track.audioUrl) {
      this.callbacks.onLoadingChange?.(false);
      this.callbacks.onError?.(`"${track.title}" için ses kaynağı bulunamadı.`);
      return;
    }

    this.mode = "audio";
    const audio = new Audio(track.audioUrl);
    audio.volume = this.muted ? 0 : this.volume;
    audio.preload = "auto";
    this.audioEl = audio;

    audio.onloadedmetadata = () => {
      if (this.activeTrackId !== track.id) return;
      this.callbacks.onLoadingChange?.(false);
      const dur = Number.isFinite(audio.duration) ? audio.duration : track.durationSec || 30;
      this.callbacks.onTimeUpdate?.(audio.currentTime, dur);
    };

    audio.ontimeupdate = () => {
      if (this.activeTrackId !== track.id) return;
      const dur = Number.isFinite(audio.duration) ? audio.duration : track.durationSec || 30;
      this.callbacks.onTimeUpdate?.(audio.currentTime, dur);
    };

    audio.onended = () => {
      if (this.activeTrackId !== track.id) return;
      this.callbacks.onEnded?.();
    };

    audio.onerror = () => {
      if (this.activeTrackId !== track.id) return;
      this.callbacks.onLoadingChange?.(false);
      this.callbacks.onError?.(`"${track.title}" yüklenirken hata oluştu.`);
    };

    audio.play().catch(() => {
      if (this.activeTrackId === track.id) {
        this.callbacks.onLoadingChange?.(false);
        this.callbacks.onError?.("Ses oynatma başlatılamadı.");
      }
    });
  }

  public async play(track: Track) {
    if (this.activeTrackId === track.id) {
      this.isPausedRequested = false;
      if (this.mode === "yt" && this.ytPlayer && this.ytReady) {
        this.applyVolumeToYt();
        this.ytPlayer.playVideo();
        this.startYtPolling();
        return;
      }
      if (this.mode === "audio" && this.audioEl) {
        this.audioEl.volume = this.muted ? 0 : this.volume;
        this.audioEl.play().catch(() => {
          this.callbacks.onError?.("Ses oynatılamadı.");
        });
        return;
      }
    }

    this.stop();
    this.activeTrackId = track.id;
    this.activeTrack = track;
    this.isPausedRequested = false;
    this.callbacks.onLoadingChange?.(true);

    // YouTube API ve video aday çözümlemesini paralel başlat
    const apiPromise = this.loadYouTubeAPI().catch(() => undefined);

    const cacheKey = `${track.id}|${track.title}|${track.artist}`;
    let candidates =
      track.youtubeIds && track.youtubeIds.length > 0
        ? track.youtubeIds
        : this.ytCache.get(cacheKey) ?? [];
    if (candidates.length === 0) {
      try {
        const { apiUrl } = await import("./api");
        const res = await fetch(
          apiUrl(
            `/api/youtube-resolve?q=${encodeURIComponent(
              `${track.artist} ${track.title}`
            )}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(
              track.artist
            )}&duration=${track.durationSec || 0}`
          )
        );
        const ct = res.headers.get("content-type") || "";
        if (res.ok && ct.includes("application/json")) {
          const data = (await res.json()) as { videoIds?: string[] };
          if (Array.isArray(data.videoIds) && data.videoIds.length > 0) {
            candidates = data.videoIds;
            this.ytCache.set(cacheKey, candidates);
          }
        }
      } catch {
        // fallback aşağıda
      }
    }

    await apiPromise;

    if (this.activeTrackId !== track.id || this.isPausedRequested) {
      this.callbacks.onLoadingChange?.(false);
      return;
    }

    if (candidates.length > 0 && this.ytPlayer && this.ytReady) {
      this.mode = "yt";
      this.ytCandidates = candidates;
      this.ytCandidateIdx = 0;
      this.applyVolumeToYt();
      this.startYtWatchdog(track.id);
      this.ytPlayer.loadVideoById(candidates[0]);
      return;
    }

    if (this.activeTrackId !== track.id || this.isPausedRequested) {
      this.callbacks.onLoadingChange?.(false);
      return;
    }
    this.playHtmlAudio(track);
  }
}

export const audioEngine = new StudioAudioEngine();
