import { useState, useEffect } from "react";
import { X, FileText, Sparkles, Loader2 } from "lucide-react";
import { Track } from "../types";
import { CoverArt } from "./CoverArt";
import { fetchLyricsWithFallback } from "../utils/api";

interface LyricsDrawerProps {
  track: Track | null;
  open: boolean;
  onClose: () => void;
  onSelectArtist: (artist: string) => void;
  onAskAiLyrics: (track: Track, lyrics: string | null) => void;
}

export function LyricsDrawer({
  track,
  open,
  onClose,
  onSelectArtist,
  onAskAiLyrics,
}: LyricsDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !track) return;

    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    setError(null);

    fetchLyricsWithFallback(track.artist, track.title)
      .then((data) => {
        if (cancelled) return;
        if (data.plainLyrics) {
          setLyrics(data.plainLyrics);
        } else if (data.syncedLyrics) {
          // Zaman damgalarını temizleyerek düz metin göster
          const cleaned = data.syncedLyrics
            .replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, "")
            .trim();
          setLyrics(cleaned);
        } else {
          setLyrics(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Şarkı sözleri alınırken bir sorun oluştu.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, track?.id]);

  if (!open || !track) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md h-full bg-[#060608] border-l border-white/[0.08] flex flex-col shadow-2xl">
        {/* Başlık */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#9E7358]" />
            <h3 className="text-sm font-semibold text-white">Şarkı Sözleri</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sözleri kapat"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Parça Kartı */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between gap-3 bg-[#0B0A0A] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <CoverArt
              src={track.coverUrl}
              title={track.title}
              accentTone={track.accentTone}
              sizeClass="w-12 h-12"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                {track.title}
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectArtist(track.artist);
                  onClose();
                }}
                className="text-xs text-[#9E7358] hover:underline truncate block"
              >
                {track.artist}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onAskAiLyrics(track, lyrics);
              onClose();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-medium hover:bg-[#664330] transition-colors shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Yorumla</span>
          </button>
        </div>

        {/* Sözler İçeriği */}
        <div className="flex-1 overflow-y-auto studio-scroll px-6 py-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-[#8E929C] gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[#9E7358]" />
              <span className="text-xs">Şarkı sözleri getiriliyor...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-200">
              {error}
            </div>
          ) : lyrics ? (
            <div className="whitespace-pre-line text-[15px] leading-[1.85] text-[#E6E2DC] font-normal">
              {lyrics}
            </div>
          ) : (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[#8E929C]">
                Bu parça için kayıtlı şarkı sözü bulunamadı (enstrümantal veya
                arşiv dışı olabilir).
              </p>
              <button
                type="button"
                onClick={() => {
                  onAskAiLyrics(track, null);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-medium hover:bg-[#664330]"
              >
                AI'ya Sözlerini ve Hikayesini Sor
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
