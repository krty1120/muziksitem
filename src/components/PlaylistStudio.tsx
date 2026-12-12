import { useState } from "react";
import {
  Play,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  ListMusic,
  Sparkles,
  Search,
} from "lucide-react";
import { Playlist, Track } from "../types";
import { formatDuration } from "../data/catalog";
import { CoverArt } from "./CoverArt";
import { TrackRow } from "./TrackRow";

interface PlaylistStudioProps {
  playlists: Playlist[];
  selectedPlaylistId: string | null;
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: string[];
  onSelectPlaylist: (id: string) => void;
  onOpenNewPlaylist: () => void;
  onOpenMoodGenerator: () => void;
  onDeletePlaylist: (id: string) => void;
  onUpdatePlaylist: (id: string, name: string, description: string) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onPlayTrack: (track: Track, queueIds?: string[]) => void;
  onToggleLike: (trackId: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onMoveTrackInPlaylist: (
    playlistId: string,
    index: number,
    direction: "up" | "down"
  ) => void;
  onInspectTrack: (track: Track) => void;
  onOpenLyrics: (track: Track) => void;
  onSelectArtist: (artist: string) => void;
}

export function PlaylistStudio({
  playlists,
  selectedPlaylistId,
  tracks,
  currentTrackId,
  isPlaying,
  likedIds,
  onSelectPlaylist,
  onOpenNewPlaylist,
  onOpenMoodGenerator,
  onDeletePlaylist,
  onUpdatePlaylist,
  onPlayPlaylist,
  onPlayTrack,
  onToggleLike,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onMoveTrackInPlaylist,
  onInspectTrack,
  onOpenLyrics,
  onSelectArtist,
}: PlaylistStudioProps) {
  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const activeTracks = activePlaylist
    ? activePlaylist.trackIds
        .map((id) => trackMap.get(id))
        .filter((t): t is Track => Boolean(t))
    : [];

  const totalDuration = activeTracks.reduce((acc, t) => acc + t.durationSec, 0);

  const startEdit = () => {
    if (!activePlaylist) return;
    setEditName(activePlaylist.name);
    setEditDesc(activePlaylist.description);
    setIsEditing(true);
  };

  const saveEdit = () => {
    if (!activePlaylist || !editName.trim()) return;
    onUpdatePlaylist(activePlaylist.id, editName.trim(), editDesc.trim());
    setIsEditing(false);
  };

  const filteredCatalogForPicker = tracks.filter((t) => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      t.mood.toLowerCase().includes(q)
    );
  });

  if (playlists.length === 0) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#121318]/80 p-10 text-center">
        <ListMusic className="w-10 h-10 text-[#8E929C] mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-white mb-2">
          Henüz Çalma Listeniz Yok
        </h2>
        <p className="text-sm text-[#8E929C] max-w-md mx-auto mb-6">
          Kendi parçalarınızı bir araya getirerek özel bir akış oluşturabilir veya
          ruh halinize göre yapay zekaya liste kurdurabilirsiniz.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenNewPlaylist}
            className="px-4 py-2.5 rounded-lg bg-[#523526] text-[#F7F1EB] border border-[#7D553F]/50 hover:bg-[#664330] transition-colors whitespace-nowrap"
          >
            Yeni Liste Oluştur
          </button>
          <button
            type="button"
            onClick={onOpenMoodGenerator}
            className="px-4 py-2.5 rounded-lg border border-white/15 bg-white/[0.04] text-sm font-medium text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            Ruh Halime Göre Oluştur
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Üst Liste Seçici Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2 overflow-x-auto studio-scroll pb-1">
          {playlists.map((pl) => {
            const active = activePlaylist?.id === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  onSelectPlaylist(pl.id);
                  setIsEditing(false);
                }}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-[#23262F] text-white border border-white/15"
                    : "text-[#8E929C] hover:text-white hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                {pl.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMoodGenerator}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/12 bg-white/[0.04] text-xs font-medium text-[#E5E7EB] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#9E7358]" />
            <span>Ruh Halinden Kur</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewPlaylist}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-semibold hover:bg-[#664330] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Yeni Liste</span>
          </button>
        </div>
      </div>

      {/* Seçili Liste Detay Başlığı */}
      {activePlaylist && (
        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/85 p-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/[0.08]">
            <div className="flex items-start gap-5 min-w-0 flex-1">
              <CoverArt
                src={activePlaylist.coverUrl ?? activeTracks[0]?.coverUrl}
                title={activePlaylist.name}
                accentTone={activeTracks[0]?.accentTone ?? "#8E6E3B"}
                sizeClass="w-24 h-24 sm:w-28 sm:h-28"
              />

              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <div className="space-y-2.5 max-w-lg">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Çalma listesi adı"
                      className="w-full px-3 py-2 rounded-lg bg-[#0A0B0E] border border-white/15 text-white text-base font-semibold focus:outline-none focus:border-[#9E7358]"
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Kısa açıklama"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#0A0B0E] border border-white/15 text-[#B8BCC6] text-sm focus:outline-none focus:border-[#9E7358]"
                    />
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={saveEdit}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#9E7358] text-[#08080A] text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Kaydet</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-white/[0.06] text-xs text-[#D5D8E0]"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>İptal</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-xs text-[#8E929C] mb-1">
                      Çalma Listesi · {activePlaylist.mood}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight truncate">
                      {activePlaylist.name}
                    </h2>
                    <p className="text-sm text-[#A1A6B3] mt-1.5 max-w-2xl leading-relaxed">
                      {activePlaylist.description || "Kişisel müzik akışı."}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-[#8E929C] mt-3 font-mono-tabular">
                      <span>{activeTracks.length} parça</span>
                      <span aria-hidden="true">·</span>
                      <span>Toplam {formatDuration(totalDuration)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Oluşturma {activePlaylist.createdAt}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={activeTracks.length === 0}
                onClick={() => onPlayPlaylist(activePlaylist)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#523526] text-[#F7F1EB] border border-[#7D553F]/50 hover:bg-[#664330] transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Listeyi Çal</span>
              </button>

              <button
                type="button"
                onClick={() => setPickerOpen((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap ${
                  pickerOpen
                    ? "border-[#9E7358]/50 bg-[#9E7358]/10 text-[#9E7358]"
                    : "border-white/12 bg-white/[0.04] text-[#E5E7EB] hover:bg-white/[0.08]"
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Parça Ekle</span>
              </button>

              <button
                type="button"
                onClick={startEdit}
                aria-label="Listeyi düzenle"
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-white/12 bg-white/[0.03] text-[#A1A6B3] hover:text-white transition-colors"
              >
                <Pencil className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onDeletePlaylist(activePlaylist.id)}
                aria-label="Listeyi sil"
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-white/12 bg-white/[0.03] text-[#A1A6B3] hover:text-[#F87171] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Katalogdan Hızlı Parça Ekleme Çekmecesi */}
          {pickerOpen && (
            <div className="my-5 p-4 rounded-lg bg-[#0B0C10] border border-white/[0.08]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div className="text-sm font-medium text-white">
                  Katalogdan Parça Seç ({activePlaylist.name})
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#7D828D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="Şarkı, sanatçı veya tür ara..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#14161D] border border-white/10 text-xs text-white placeholder:text-[#6E737E] focus:outline-none focus:border-[#9E7358]"
                  />
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto studio-scroll divide-y divide-white/[0.05]">
                {filteredCatalogForPicker.map((t) => {
                  const alreadyIn = activePlaylist.trackIds.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-2 px-1"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F2F2F5] truncate">
                          {t.title}
                        </div>
                        <div className="text-xs text-[#8E929C] truncate">
                          {t.artist} · {t.genre} · {t.bpm} BPM
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          alreadyIn
                            ? onRemoveTrackFromPlaylist(activePlaylist.id, t.id)
                            : onAddTrackToPlaylist(activePlaylist.id, t.id)
                        }
                        className={`px-3 py-1 rounded-md text-xs font-medium shrink-0 transition-colors ${
                          alreadyIn
                            ? "bg-white/[0.08] text-[#9E7358] hover:bg-white/[0.12]"
                            : "bg-[#523526] text-[#F7F1EB] border border-[#7D553F]/50 hover:bg-[#664330]"
                        }`}
                      >
                        {alreadyIn ? "Eklendi (Çıkar)" : "Ekle"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Liste Parça Tablosu */}
          <div className="mt-4">
            {activeTracks.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm text-[#8E929C] mb-3">
                  Bu listede henüz parça bulunmuyor.
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-4 py-2 rounded-lg bg-white/[0.06] text-xs font-medium text-white hover:bg-white/[0.1] transition-colors"
                >
                  Katalogdan İlk Parçayı Ekle
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {activeTracks.map((track, idx) => (
                  <TrackRow
                    key={`${activePlaylist.id}-${track.id}`}
                    index={idx}
                    track={track}
                    isCurrent={currentTrackId === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.includes(track.id)}
                    playlists={playlists}
                    onPlay={(t) => onPlayTrack(t, activePlaylist.trackIds)}
                    onToggleLike={onToggleLike}
                    onAddToPlaylist={onAddTrackToPlaylist}
                    onInspect={onInspectTrack}
                    onOpenLyrics={onOpenLyrics}
                    onSelectArtist={onSelectArtist}
                    playlistMode
                    canMoveUp={idx > 0}
                    canMoveDown={idx < activeTracks.length - 1}
                    onMoveUp={() =>
                      onMoveTrackInPlaylist(activePlaylist.id, idx, "up")
                    }
                    onMoveDown={() =>
                      onMoveTrackInPlaylist(activePlaylist.id, idx, "down")
                    }
                    onRemoveFromPlaylist={() =>
                      onRemoveTrackFromPlaylist(activePlaylist.id, track.id)
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
