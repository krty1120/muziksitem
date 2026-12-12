import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Volume2,
  VolumeX,
  Sparkles,
  FileText,
  Loader2,
} from "lucide-react";
import { Track } from "../types";
import { formatDuration } from "../data/catalog";
import { CoverArt } from "./CoverArt";

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  isLoadingAudio?: boolean;
  progressSec: number;
  audioDurationSec?: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onAskAboutTrack: (track: Track) => void;
  onOpenLyrics: (track: Track) => void;
  onSelectArtist: (artist: string) => void;
}

export function PlayerBar({
  track,
  isPlaying,
  isLoadingAudio = false,
  progressSec,
  audioDurationSec,
  volume,
  muted,
  shuffle,
  repeat,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onToggleRepeat,
  onAskAboutTrack,
  onOpenLyrics,
  onSelectArtist,
}: PlayerBarProps) {
  const duration = audioDurationSec && audioDurationSec > 0 ? audioDurationSec : track?.durationSec ?? 0;
  const pct = duration > 0 ? Math.min(100, (progressSec / duration) * 100) : 0;

  return (
    <footer className="h-[74px] shrink-0 border-t border-white/[0.08] bg-[#040405]/95 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4 z-30">
      {/* Sol: Çalan Parça */}
      <div className="flex items-center gap-3 min-w-0 w-1/3 max-w-[300px]">
        {track ? (
          <>
            <CoverArt
              src={track.coverUrl}
              title={track.title}
              accentTone={track.accentTone}
              sizeClass="w-11 h-11"
              isPlaying={isPlaying}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-white truncate">
                {track.title}
              </div>
              <button
                type="button"
                onClick={() => onSelectArtist(track.artist)}
                className="text-xs text-[#8E929C] hover:text-[#B5896D] hover:underline truncate block max-w-full text-left"
              >
                {track.artist} · {track.album}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onOpenLyrics(track)}
              title="Şarkı Sözleri"
              aria-label="Şarkı Sözleri"
              className="hidden sm:flex w-8 h-8 items-center justify-center rounded-md text-[#8E929C] hover:text-[#B5896D] transition-colors shrink-0"
            >
              <FileText className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onAskAboutTrack(track)}
              title="AI'ya bu parçayı sor"
              aria-label="AI'ya bu parçayı sor"
              className="hidden sm:flex w-8 h-8 items-center justify-center rounded-md text-[#8E929C] hover:text-[#B5896D] transition-colors shrink-0"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="text-xs text-[#7D828D]">
            Dinlemek için bir parça seçin
          </div>
        )}
      </div>

      {/* Orta: Kontroller ve İlerleme Çubuğu */}
      <div className="flex flex-col items-center gap-1.5 flex-1 max-w-xl">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Karıştır"
            className={`hidden sm:flex w-8 h-8 items-center justify-center rounded-md transition-colors ${
              shuffle ? "text-[#B5896D]" : "text-[#7D828D] hover:text-white"
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            disabled={!track}
            aria-label="Önceki parça"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#B8BCC6] hover:text-white disabled:opacity-30"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!track}
            aria-label={isPlaying ? "Duraklat" : "Oynat"}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] hover:bg-[#664330] transition-colors disabled:opacity-40"
          >
            {isPlaying && isLoadingAudio ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!track}
            aria-label="Sonraki parça"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#B8BCC6] hover:text-white disabled:opacity-30"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleRepeat}
            aria-label="Tekrarla"
            className={`hidden sm:flex w-8 h-8 items-center justify-center rounded-md transition-colors ${
              repeat ? "text-[#B5896D]" : "text-[#7D828D] hover:text-white"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-full flex items-center gap-2.5">
          <span className="text-[11px] font-mono-tabular text-[#8E929C] w-10 text-right">
            {formatDuration(progressSec)}
          </span>
          <div className="relative flex-1 h-4 flex items-center group">
            <div className="w-full h-1 rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-[#7A523B] transition-[width] duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 240}
              value={progressSec}
              disabled={!track}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Parça konumu"
              className="absolute inset-0 w-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>
          <span className="text-[11px] font-mono-tabular text-[#8E929C] w-10">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Sağ: Ses Seviyesi */}
      <div className="hidden md:flex items-center justify-end gap-2 w-1/3 max-w-[200px]">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Sesi aç" : "Sesi kapat"}
          className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white"
        >
          {muted || volume === 0 ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={muted ? 0 : volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Ses düzeyi"
          className="w-24 accent-[#7A523B] cursor-pointer"
        />
      </div>
    </footer>
  );
}
