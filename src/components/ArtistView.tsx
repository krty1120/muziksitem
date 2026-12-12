import { useState, useEffect } from "react";
import { ArrowLeft, Play, Sparkles, Loader2, Disc3 } from "lucide-react";
import { ArtistProfileData, Playlist, Track } from "../types";
import { CoverArt } from "./CoverArt";
import { TrackRow } from "./TrackRow";
import { fetchArtistTracksWithFallback } from "../utils/api";

interface ArtistViewProps {
  artistName: string;
  localTracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: string[];
  playlists: Playlist[];
  onBack: () => void;
  onPlayTrack: (track: Track, queueIds?: string[]) => void;
  onToggleLike: (trackId: string) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onInspectTrack: (track: Track) => void;
  onOpenLyrics: (track: Track) => void;
  onAskAiAboutArtist: (artistName: string) => void;
  onMergeDiscoveredTracks: (tracks: Track[]) => void;
}

export function ArtistView({
  artistName,
  localTracks,
  currentTrackId,
  isPlaying,
  likedIds,
  playlists,
  onBack,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onInspectTrack,
  onOpenLyrics,
  onAskAiAboutArtist,
  onMergeDiscoveredTracks,
}: ArtistViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ArtistProfileData | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchArtistTracksWithFallback(artistName)
      .then((data) => {
        if (cancelled) return;
        // Yerel katalogdaki aynı grup şarkılarıyla birleştir
        const lower = artistName.toLowerCase();
        const matchingLocal = localTracks.filter((t) =>
          t.artist.toLowerCase().includes(lower)
        );
        const seen = new Set(
          matchingLocal.map((t) => t.title.toLowerCase().trim())
        );
        const combined = [...matchingLocal];
        for (const rt of data.tracks) {
          const key = rt.title.toLowerCase().trim();
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(rt);
          }
        }
        onMergeDiscoveredTracks(combined);
        setProfile({
          ...data,
          tracks: combined,
          coverUrl: data.coverUrl || matchingLocal[0]?.coverUrl,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        const lower = artistName.toLowerCase();
        const matchingLocal = localTracks.filter((t) =>
          t.artist.toLowerCase().includes(lower)
        );
        if (matchingLocal.length > 0) {
          setProfile({
            artistName,
            coverUrl: matchingLocal[0].coverUrl,
            genres: Array.from(new Set(matchingLocal.map((t) => t.genre))),
            albums: Array.from(new Set(matchingLocal.map((t) => t.album))),
            tracks: matchingLocal,
          });
        } else {
          setError(
            err instanceof Error ? err.message : "Sanatçı şarkıları yüklenemedi."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [artistName]);

  const artistTracks = profile?.tracks ?? [];

  return (
    <section className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA1AC] hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Geri Dön</span>
      </button>

      {/* Grup / Sanatçı Üst Başlığı */}
      <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-6 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="flex items-start gap-5 min-w-0">
          <CoverArt
            src={profile?.coverUrl}
            title={artistName}
            sizeClass="w-24 h-24 sm:w-28 sm:h-28"
          />
          <div className="min-w-0">
            <div className="text-xs text-[#9E7358] font-medium mb-1">
              Müzik Grubu / Sanatçı
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight truncate">
              {profile?.artistName ?? artistName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#8E929C] mt-2">
              {profile?.genres && profile.genres.length > 0 && (
                <span>{profile.genres.join(" · ")}</span>
              )}
              {artistTracks.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {artistTracks.length} şarkı listelendi
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={artistTracks.length === 0}
            onClick={() => {
              if (artistTracks[0]) {
                onPlayTrack(
                  artistTracks[0],
                  artistTracks.map((t) => t.id)
                );
              }
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Tümünü Çal</span>
          </button>

          <button
            type="button"
            onClick={() => onAskAiAboutArtist(profile?.artistName ?? artistName)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs font-medium text-[#E5E7EB] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#9E7358]" />
            <span>AI'ya Grubu Sor</span>
          </button>
        </div>
      </div>

      {/* Albümler Özeti */}
      {profile?.albums && profile.albums.length > 0 && (
        <div className="text-xs text-[#8E929C] px-1">
          <span className="text-[#B8BCC6] font-medium">Albümler ve Tekliler: </span>
          {profile.albums.join(" · ")}
        </div>
      )}

      {/* Tüm Şarkılar Listesi */}
      {loading ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#08080A] p-12 flex flex-col items-center justify-center gap-3 text-[#8E929C]">
          <Loader2 className="w-6 h-6 animate-spin text-[#9E7358]" />
          <span className="text-sm">
            {artistName} grubunun bütün şarkıları getiriliyor...
          </span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
          {error}
        </div>
      ) : artistTracks.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#08080A] p-10 text-center text-sm text-[#8E929C]">
          <Disc3 className="w-8 h-8 mx-auto mb-3 text-[#6E737E]" />
          Bu grup için şarkı bulunamadı.
        </div>
      ) : (
        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-2 divide-y divide-white/[0.04]">
          {artistTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              index={idx}
              track={track}
              isCurrent={currentTrackId === track.id}
              isPlaying={isPlaying}
              isLiked={likedIds.includes(track.id)}
              playlists={playlists}
              onPlay={(t) =>
                onPlayTrack(
                  t,
                  artistTracks.map((item) => item.id)
                )
              }
              onToggleLike={onToggleLike}
              onAddToPlaylist={onAddToPlaylist}
              onInspect={onInspectTrack}
              onOpenLyrics={onOpenLyrics}
            />
          ))}
        </div>
      )}
    </section>
  );
}
