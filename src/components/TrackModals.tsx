import { useState, FormEvent } from "react";
import { X, Sparkles, Music2, Disc3, Loader2 } from "lucide-react";
import {
  MoodPlaylistSuggestion,
  SynthProfile,
  Track,
  TrackMood,
} from "../types";
import { CoverArt } from "./CoverArt";
import { formatDuration } from "../data/catalog";
import {
  apiUrl,
  fetchJsonSafe,
  generateLocalMoodPlaylist,
} from "../utils/api";

const TRACK_MOODS: TrackMood[] = [
  "Odaklanma",
  "Melankolik",
  "Gece Sürüşü",
  "Enerjik",
  "Sakin",
];

interface NewPlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string, mood: TrackMood) => void;
}

export function NewPlaylistModal({
  open,
  onClose,
  onCreate,
}: NewPlaylistModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [mood, setMood] = useState<TrackMood>("Gece Sürüşü");

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim(), description.trim(), mood);
    setName("");
    setDescription("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl border border-white/12 bg-[#08080A] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">
            Yeni Çalma Listesi Oluştur
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#B8BCC6] mb-1.5">
              Liste Adı
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Gece Yarısı Stüdyo"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white placeholder:text-[#6E737E] focus:outline-none focus:border-[#9E7358]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BCC6] mb-1.5">
              Ruh Hali Odağı
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TRACK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    mood === m
                      ? "bg-[#9E7358]/15 border-[#9E7358] text-[#9E7358]"
                      : "bg-[#090A0D] border-white/10 text-[#9CA1AC] hover:text-white"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BCC6] mb-1.5">
              Açıklama (İsteğe Bağlı)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bu listenin atmosferini veya hikayesini yazın..."
              className="w-full px-3.5 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white placeholder:text-[#6E737E] focus:outline-none focus:border-[#9E7358]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-[#9CA1AC] hover:text-white"
            >
              İptal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors"
            >
              Listeyi Oluştur
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddCustomTrackModalProps {
  open: boolean;
  onClose: () => void;
  onAddTrack: (track: Track) => void;
}

export function AddCustomTrackModal({
  open,
  onClose,
  onAddTrack,
}: AddCustomTrackModalProps) {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [genre, setGenre] = useState("Alternatif / Elektronik");
  const [mood, setMood] = useState<TrackMood>("Odaklanma");
  const [bpm, setBpm] = useState("104");
  const [musicalKey, setMusicalKey] = useState("La Minör (Am)");
  const [technicalNotes, setTechnicalNotes] = useState("");

  if (!open) return null;

  const profileForMood: Record<TrackMood, SynthProfile> = {
    Odaklanma: "lofi_rhodes",
    Melankolik: "analog_pad",
    "Gece Sürüşü": "synthwave_arp",
    Enerjik: "anatolian_pluck",
    Sakin: "midnight_jazz",
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim()) return;

    const newTrack: Track = {
      id: `custom-${Date.now()}`,
      title: title.trim(),
      artist: artist.trim(),
      album: "Kişisel Arşiv",
      year: 2026,
      genre: genre.trim() || "Bağımsız",
      mood,
      bpm: Math.min(200, Math.max(50, Number(bpm) || 100)),
      musicalKey: musicalKey.trim() || "Do Minör (Cm)",
      durationSec: 210,
      accentTone: "#A67C3B",
      synthProfile: profileForMood[mood],
      rootHz: 130.81,
      technicalNotes:
        technicalNotes.trim() ||
        "Kullanıcı tarafından stüdyo arşivine eklenen özel parça.",
      isCustom: true,
    };

    onAddTrack(newTrack);
    setTitle("");
    setArtist("");
    setTechnicalNotes("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/12 bg-[#08080A] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">
            Kataloğa Kendi Parçanı Ekle
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
                Şarkı Adı
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Boş Sokaklar"
                className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white focus:outline-none focus:border-[#9E7358]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
                Sanatçı
              </label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Örn: Deniz K."
                className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white focus:outline-none focus:border-[#9E7358]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
                Tür
              </label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white focus:outline-none focus:border-[#9E7358]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
                Tempo (BPM)
              </label>
              <input
                type="number"
                min={50}
                max={200}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#9E7358]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
                Ton / Makam
              </label>
              <input
                type="text"
                value={musicalKey}
                onChange={(e) => setMusicalKey(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white focus:outline-none focus:border-[#9E7358]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BCC6] mb-1.5">
              Ruh Hali
            </label>
            <div className="flex flex-wrap gap-2">
              {TRACK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    mood === m
                      ? "bg-[#9E7358]/15 border-[#9E7358] text-[#9E7358]"
                      : "bg-[#090A0D] border-white/10 text-[#9CA1AC] hover:text-white"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BCC6] mb-1">
              Müzikal / Teknik Not (İsteğe Bağlı)
            </label>
            <textarea
              rows={2}
              value={technicalNotes}
              onChange={(e) => setTechnicalNotes(e.target.value)}
              placeholder="Enstrümanlar, miks karakteri veya parça hikayesi..."
              className="w-full px-3 py-2 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white focus:outline-none focus:border-[#9E7358]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-[#9CA1AC] hover:text-white"
            >
              İptal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors"
            >
              Parçayı Ekle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TrackInspectorModalProps {
  track: Track | null;
  onClose: () => void;
  onAskAssistant: (prompt: string) => void;
}

export function TrackInspectorModal({
  track,
  onClose,
  onAskAssistant,
}: TrackInspectorModalProps) {
  if (!track) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/12 bg-[#08080A] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-4 min-w-0">
            <CoverArt
              src={track.coverUrl}
              title={track.title}
              accentTone={track.accentTone}
              sizeClass="w-16 h-16"
            />
            <div className="min-w-0">
              <div className="text-xs text-[#8E929C]">
                {track.album} · {track.year}
              </div>
              <h3 className="text-xl font-bold text-white truncate">
                {track.title}
              </h3>
              <div className="text-sm text-[#B8BCC6]">{track.artist}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-y border-white/[0.08] text-xs">
          <div>
            <div className="text-[#7D828D] mb-0.5">Tür</div>
            <div className="text-[#F2F2F5] font-medium truncate">{track.genre}</div>
          </div>
          <div>
            <div className="text-[#7D828D] mb-0.5">Ruh Hali</div>
            <div className="text-[#F2F2F5] font-medium">{track.mood}</div>
          </div>
          <div>
            <div className="text-[#7D828D] mb-0.5">Tempo & Ton</div>
            <div className="text-[#F2F2F5] font-mono-tabular">
              {track.bpm} BPM · {track.musicalKey}
            </div>
          </div>
          <div>
            <div className="text-[#7D828D] mb-0.5">Süre</div>
            <div className="text-[#F2F2F5] font-mono-tabular">
              {formatDuration(track.durationSec)}
            </div>
          </div>
        </div>

        <div className="py-4">
          <div className="text-xs font-medium text-[#8E929C] mb-1.5">
            Prodüksiyon ve Müzikoloji Notları
          </div>
          <p className="text-sm text-[#D5D8E0] leading-relaxed">
            {track.technicalNotes}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              onAskAssistant(
                `"${track.title}" (${track.artist}, ${track.genre}, ${track.bpm} BPM, ${track.musicalKey}) parçasının harmonik yapısını, prodüksiyon yaklaşımını ve bu tınıya benzer gerçek şarkı önerilerini anlatır mısın?`
              );
              onClose();
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Teknik Analizi İste</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface MoodGeneratorModalProps {
  open: boolean;
  tracks: Track[];
  onClose: () => void;
  onSaveGeneratedPlaylist: (suggestion: MoodPlaylistSuggestion) => void;
}

export function MoodGeneratorModal({
  open,
  tracks,
  onClose,
  onSaveGeneratedPlaylist,
}: MoodGeneratorModalProps) {
  const [moodPrompt, setMoodPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MoodPlaylistSuggestion | null>(null);

  if (!open) return null;

  const presets = [
    "Yağmurlu bir akşam evde kahve içerken derin düşüncelere dalmak istiyorum.",
    "Gece otoyolda tek başıma araba sürüyorum, atmosferik ve ritmik olsun.",
    "Kod yazarken veya tasarım yaparken dikkatimi dağıtmayacak akıcı sesler.",
    "Enerjimi yükseltecek, Anadolu tınılarıyla modern elektronikleri birleştiren bir akış.",
  ];

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!moodPrompt.trim() || loading) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetchJsonSafe<
        MoodPlaylistSuggestion & { error?: string }
      >(apiUrl("/api/mood-playlist"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moodPrompt: moodPrompt.trim(),
          catalogTracks: tracks.map((t) => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            genre: t.genre,
            mood: t.mood,
            bpm: t.bpm,
            musicalKey: t.musicalKey,
          })),
        }),
      });

      if (res.ok && res.data) {
        setResult(res.data);
      } else if (res.isStaticMissing) {
        setResult(generateLocalMoodPlaylist(moodPrompt.trim(), tracks));
      } else {
        throw new Error(res.data?.error || "Liste oluşturulamadı.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Beklenmeyen bir hata oluştu."
      );
    } finally {
      setLoading(false);
    }
  };

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const matchedTracks = (result?.selectedTrackIds ?? [])
    .map((id) => trackMap.get(id))
    .filter((t): t is Track => Boolean(t));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-xl border border-white/12 bg-[#08080A] p-6 shadow-2xl max-h-[90vh] overflow-y-auto studio-scroll">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#9E7358]" />
            <h3 className="text-lg font-semibold text-white">
              Ruh Haline Göre Çalma Listesi Kur
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="space-y-3">
          <textarea
            rows={3}
            value={moodPrompt}
            onChange={(e) => setMoodPrompt(e.target.value)}
            placeholder="Şu an nasıl hissediyorsun, neredesin veya nasıl bir müzikal atmosfer arıyorsun?"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#090A0D] border border-white/12 text-sm text-white placeholder:text-[#6E737E] focus:outline-none focus:border-[#9E7358]"
          />

          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setMoodPrompt(p)}
                className="text-left text-xs px-2.5 py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-[#B8BCC6] transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={loading || !moodPrompt.trim()}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors disabled:opacity-45"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analiz Ediliyor...</span>
                </>
              ) : (
                <>
                  <Disc3 className="w-4 h-4" />
                  <span>Ruh Halimi Analiz Et</span>
                </>
              )}
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-300">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-5 pt-5 border-t border-white/[0.08] space-y-4">
            <div>
              <div className="text-xs text-[#9E7358] font-medium mb-1">
                Ruh Hali Analizi · {result.suggestedMoodTag}
              </div>
              <h4 className="text-lg font-bold text-white">
                {result.playlistTitle}
              </h4>
              <p className="text-sm text-[#B8BCC6] mt-1">
                {result.playlistDescription}
              </p>
              <p className="text-xs text-[#8E929C] mt-2 leading-relaxed">
                {result.moodAnalysis}
              </p>
            </div>

            {matchedTracks.length > 0 && (
              <div>
                <div className="text-xs font-medium text-[#8E929C] mb-2">
                  Listeye Eklenecek Stüdyo Parçaları ({matchedTracks.length})
                </div>
                <div className="space-y-1.5">
                  {matchedTracks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0A0B0F] border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Music2 className="w-3.5 h-3.5 text-[#9E7358] shrink-0" />
                        <span className="text-xs font-medium text-white truncate">
                          {t.title}
                        </span>
                        <span className="text-xs text-[#8E929C] truncate">
                          — {t.artist}
                        </span>
                      </div>
                      <span className="text-xs font-mono-tabular text-[#7D828D] shrink-0">
                        {t.bpm} BPM
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.externalRecommendations &&
              result.externalRecommendations.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-[#8E929C] mb-2">
                    Ek Dinleme Önerileri
                  </div>
                  <div className="space-y-2">
                    {result.externalRecommendations.map((rec, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-lg bg-white/[0.03] text-xs"
                      >
                        <div className="font-medium text-[#F2F2F5]">
                          {rec.title} — {rec.artist}
                        </div>
                        <div className="text-[#8E929C] mt-0.5">{rec.reason}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  onSaveGeneratedPlaylist(result);
                  setResult(null);
                  setMoodPrompt("");
                  onClose();
                }}
                className="px-5 py-2.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors"
              >
                Listelerime Kaydet ve Çal
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
