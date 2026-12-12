import { useState, useRef, useEffect } from "react";
import {
  Play,
  Pause,
  Heart,
  Plus,
  Info,
  Check,
  ArrowUp,
  ArrowDown,
  Trash2,
  FileText,
} from "lucide-react";
import { Playlist, Track } from "../types";
import { formatDuration } from "../data/catalog";
import { CoverArt } from "./CoverArt";

interface TrackRowProps {
  index: number;
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  playlists: Playlist[];
  onPlay: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onInspect: (track: Track) => void;
  onOpenLyrics?: (track: Track) => void;
  onSelectArtist?: (artist: string) => void;
  playlistMode?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemoveFromPlaylist?: () => void;
}

export function TrackRow({
  index,
  track,
  isCurrent,
  isPlaying,
  isLiked,
  playlists,
  onPlay,
  onToggleLike,
  onAddToPlaylist,
  onInspect,
  onOpenLyrics,
  onSelectArtist,
  playlistMode = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onRemoveFromPlaylist,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  return (
    <div
      className={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 ${
        isCurrent ? "bg-white/[0.06]" : "hover:bg-white/[0.035]"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={
            isCurrent && isPlaying
              ? `${track.title} duraklat`
              : `${track.title} çal`
          }
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md text-xs font-mono-tabular text-[#8E929C] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7358]"
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 text-[#9E7358]" />
          ) : (
            <>
              <span className="group-hover:hidden">
                {String(index + 1).padStart(2, "0")}
              </span>
              <Play className="w-4 h-4 hidden group-hover:block text-[#9E7358] fill-[#9E7358]" />
            </>
          )}
        </button>

        <CoverArt
          src={track.coverUrl}
          title={track.title}
          accentTone={track.accentTone}
          sizeClass="w-10 h-10"
          isPlaying={isCurrent && isPlaying}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onPlay(track)}
              className={`text-sm font-medium truncate text-left transition-colors ${
                isCurrent ? "text-[#B5896D]" : "text-[#F2F2F5] hover:text-white"
              }`}
            >
              {track.title}
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#8E929C] truncate">
            {onSelectArtist ? (
              <button
                type="button"
                onClick={() => onSelectArtist(track.artist)}
                className="text-[#B8BCC6] hover:text-[#B5896D] hover:underline truncate"
              >
                {track.artist}
              </button>
            ) : (
              <span className="text-[#B8BCC6] truncate">{track.artist}</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="truncate">{track.genre}</span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline truncate">{track.mood}</span>
          </div>
        </div>
      </div>

      <div className="hidden xl:flex items-center gap-2 text-xs text-[#7D828D] shrink-0">
        <span>{track.musicalKey}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-tabular">{track.bpm} BPM</span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <span className="text-xs font-mono-tabular text-[#8E929C] w-12 text-right mr-1">
          {formatDuration(track.durationSec)}
        </span>

        <button
          type="button"
          onClick={() => onToggleLike(track.id)}
          aria-label={isLiked ? "Beğeniyi kaldır" : "Parçayı beğen"}
          className={`w-9 h-9 flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7358] ${
            isLiked ? "text-[#B5896D]" : "text-[#7D828D] hover:text-white"
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? "fill-[#B5896D]" : ""}`} />
        </button>

        {onOpenLyrics && (
          <button
            type="button"
            onClick={() => onOpenLyrics(track)}
            aria-label={`${track.title} şarkı sözleri`}
            title="Şarkı Sözleri"
            className="w-9 h-9 flex items-center justify-center rounded-md text-[#7D828D] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7358]"
          >
            <FileText className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onInspect(track)}
          aria-label={`${track.title} teknik detayları`}
          title="Teknik Detaylar ve AI'ya Sor"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#7D828D] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7358]"
        >
          <Info className="w-4 h-4" />
        </button>

        {playlistMode ? (
          <div className="flex items-center gap-0.5 ml-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={onMoveUp}
              aria-label="Yukarı taşı"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white disabled:opacity-25 disabled:pointer-events-none"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={onMoveDown}
              aria-label="Aşağı taşı"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white disabled:opacity-25 disabled:pointer-events-none"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRemoveFromPlaylist}
              aria-label="Listeden çıkar"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-[#F87171] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Çalma listesine ekle"
              title="Çalma Listesine Ekle"
              className="w-9 h-9 flex items-center justify-center rounded-md text-[#7D828D] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7358]"
            >
              <Plus className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 bottom-full mb-1.5 w-56 rounded-lg bg-[#0C0B0B] border border-white/12 shadow-2xl py-1.5 z-40">
                <div className="px-3 py-1.5 text-xs font-medium text-[#8E929C] border-b border-white/[0.06]">
                  Çalma Listesine Ekle
                </div>
                {playlists.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#7D828D]">
                    Henüz çalma listeniz yok.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto studio-scroll py-1">
                    {playlists.map((pl) => {
                      const exists = pl.trackIds.includes(track.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => {
                            onAddToPlaylist(pl.id, track.id);
                            setMenuOpen(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 text-[#D5D8E0] hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                          <span className="truncate">{pl.name}</span>
                          {exists && (
                            <Check className="w-3.5 h-3.5 text-[#B5896D] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
