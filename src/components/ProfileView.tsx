import { useState, useEffect, FormEvent } from "react";
import {
  Award,
  Clock,
  Disc3,
  Flame,
  Headphones,
  ListMusic,
  Music2,
  FileText,
  Crown,
  UserCheck,
  LogOut,
  LogIn,
  UserPlus,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { ListeningStats, Playlist, Track, TrackMood, UserProfile } from "../types";
import { CoverArt } from "./CoverArt";

interface ProfileViewProps {
  user: UserProfile | null;
  stats: ListeningStats;
  playlists: Playlist[];
  tracks: Track[];
  onPlayTrack: (track: Track) => void;
  onSelectArtist: (artist: string) => void;
  onOpenAuth: (mode: "login" | "register") => void;
  onGoogleSignIn: () => Promise<void>;
  onLogout: () => void;
  onUpdateProfile: (updates: {
    displayName: string;
    bio: string;
    favoriteMood: TrackMood;
  }) => Promise<void>;
}

interface BadgeDef {
  id: string;
  title: string;
  description: string;
  target: number;
  current: number;
  unit: "sec" | "count";
  icon: typeof Award;
}

const MOOD_LIST: TrackMood[] = [
  "Odaklanma",
  "Melankolik",
  "Gece Sürüşü",
  "Enerjik",
  "Sakin",
];

function formatListeningDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours} sa ${mins} dk`;
  }
  if (mins > 0) {
    return `${mins} dk ${secs} sn`;
  }
  return `${secs} sn`;
}

export function ProfileView({
  user,
  stats,
  playlists,
  tracks,
  onPlayTrack,
  onSelectArtist,
  onOpenAuth,
  onGoogleSignIn,
  onLogout,
  onUpdateProfile,
}: ProfileViewProps) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(user?.displayName ?? "");
  const [editBio, setEditBio] = useState(user?.bio ?? "");
  const [editMood, setEditMood] = useState<TrackMood>(
    user?.favoriteMood ?? "Odaklanma"
  );
  const [saving, setSaving] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  useEffect(() => {
    setEditName(user?.displayName ?? "");
    setEditBio(user?.bio ?? "");
    setEditMood(user?.favoriteMood ?? "Odaklanma");
    setEditing(false);
  }, [user?.id, user?.displayName, user?.bio, user?.favoriteMood]);

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || editName.trim().length < 2 || saving) return;
    setSaving(true);
    try {
      await onUpdateProfile({
        displayName: editName.trim(),
        bio: editBio.trim(),
        favoriteMood: editMood,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  const topTracks = Object.entries(stats.trackSeconds)
    .filter(([, sec]) => sec > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id, sec]) => ({ track: trackMap.get(id), sec }))
    .filter((item): item is { track: Track; sec: number } => Boolean(item.track));

  const topArtists = Object.entries(stats.artistSeconds)
    .filter(([, sec]) => sec > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const maxArtistSec = topArtists[0]?.[1] ?? 0;

  const topMood =
    Object.entries(stats.moodSeconds).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    "Henüz yok";

  const badges: BadgeDef[] = [
    {
      id: "first-note",
      title: "İlk Nota",
      description: "İlk şarkını çalıp stüdyo yolculuğuna başla.",
      target: 1,
      current: stats.playedTrackIds.length,
      unit: "count",
      icon: Music2,
    },
    {
      id: "coffee-vinyl",
      title: "Kahve ve Plak",
      description: "Toplam 3 dakika kesintisiz müzik dinle.",
      target: 180,
      current: stats.totalSeconds,
      unit: "sec",
      icon: Headphones,
    },
    {
      id: "night-listener",
      title: "Gece Dinleyicisi",
      description: "Toplam 10 dakika müzik dinleme süresine ulaş.",
      target: 600,
      current: stats.totalSeconds,
      unit: "sec",
      icon: Clock,
    },
    {
      id: "curator",
      title: "Küratör",
      description: "En az 3 çalma listesi oluştur.",
      target: 3,
      current: playlists.length,
      unit: "count",
      icon: ListMusic,
    },
    {
      id: "loyal-fan",
      title: "Sadık Dinleyici",
      description: "Tek bir sanatçıyı veya grubu 5 dakika dinle.",
      target: 300,
      current: maxArtistSec,
      unit: "sec",
      icon: Flame,
    },
    {
      id: "explorer",
      title: "Müzik Kaşifi",
      description: "10 farklı şarkı dinle.",
      target: 10,
      current: stats.playedTrackIds.length,
      unit: "count",
      icon: Disc3,
    },
    {
      id: "lyric-hunter",
      title: "Söz Avcısı",
      description: "Şarkı sözlerini incele ve AI ile müzik analizi yap.",
      target: 2,
      current: stats.lyricsOpenedCount + stats.aiAskedCount,
      unit: "count",
      icon: FileText,
    },
    {
      id: "master-ears",
      title: "Stüdyo Ustası",
      description: "Toplam 30 dakika dinleme süresine ulaş.",
      target: 1800,
      current: stats.totalSeconds,
      unit: "sec",
      icon: Crown,
    },
  ];

  const unlockedCount = badges.filter((b) => b.current >= b.target).length;
  const initials = user
    ? user.displayName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("") || "S"
    : "?";

  return (
    <section className="space-y-8">
      {/* Kullanıcı Hesap Kartı */}
      <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-6">
        {user ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
              <div className="flex items-center gap-4 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-full object-cover border border-[#7D553F]/60 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#3A271D] border border-[#7D553F]/60 flex items-center justify-center text-lg font-bold text-[#F7F1EB] shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#9E7358]">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      {user.authProvider === "google" ? "Google Hesabı" : `@${user.username}`} · {user.favoriteMood}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-white truncate mt-0.5">
                    {user.displayName}
                  </h1>
                  {user.bio && (
                    <p className="text-xs text-[#A1A6B3] mt-1 max-w-xl">
                      {user.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/12 bg-white/[0.04] text-xs font-medium text-[#E5E7EB] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#9E7358]" />
                  <span>Profili Düzenle</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/10 bg-[#050506] text-xs font-medium text-[#A1A6B3] hover:text-white hover:border-white/20 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Çıkış Yap</span>
                </button>
              </div>
            </div>

            {editing && (
              <form
                onSubmit={(e) => void handleSaveEdit(e)}
                className="p-4 rounded-xl bg-[#050506] border border-[#7A523B]/40 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="edit-display-name"
                      className="block text-xs text-[#8E929C] mb-1"
                    >
                      Görünen Ad
                    </label>
                    <input
                      id="edit-display-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={40}
                      required
                      className="w-full px-3 py-2 rounded-lg bg-[#08080A] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7A523B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-mood"
                      className="block text-xs text-[#8E929C] mb-1"
                    >
                      Favori Ruh Halin
                    </label>
                    <select
                      id="edit-mood"
                      value={editMood}
                      onChange={(e) => setEditMood(e.target.value as TrackMood)}
                      className="w-full px-3 py-2 rounded-lg bg-[#08080A] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7A523B]"
                    >
                      {MOOD_LIST.map((m) => (
                        <option key={m} value={m} className="bg-[#08080A]">
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="edit-bio"
                    className="block text-xs text-[#8E929C] mb-1"
                  >
                    Hakkında
                  </label>
                  <input
                    id="edit-bio"
                    type="text"
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="Müzik zevkinden bahset..."
                    maxLength={200}
                    className="w-full px-3 py-2 rounded-lg bg-[#08080A] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7A523B]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-[#8E929C] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Vazgeç</span>
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#523526] text-xs font-semibold text-[#F7F1EB] hover:bg-[#664330] disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saving ? "Kaydediliyor..." : "Kaydet"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
            <div>
              <p className="text-xs font-medium text-[#9E7358] mb-1">
                Kişisel Müzik Profili
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">
                Profilini Oluştur veya Giriş Yap
              </h1>
              <p className="text-xs text-[#A1A6B3] mt-1.5 max-w-xl">
                Adını ve şifreni belirleyerek kendi profilini oluştur; çalma listelerin, beğendiklerin ve dinleme armaların hesabına kaydedilsin.
              </p>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={googlePending}
                  onClick={() => {
                    setGooglePending(true);
                    setGoogleError(null);
                    void onGoogleSignIn()
                      .catch((err) => {
                        const msg = err instanceof Error ? err.message : String(err ?? "");
                        if (msg.includes("unauthorized-domain")) {
                          setGoogleError(
                            `Bu alan adı (${window.location.hostname}) Firebase Yetkili Alan Adları listesinde değil.`
                          );
                        } else if (msg.includes("popup-blocked")) {
                          setGoogleError("Açılır pencere engellendi; izin verip tekrar dene.");
                        } else if (!msg.includes("popup-closed-by-user")) {
                          setGoogleError("Google ile giriş yapılamadı, tekrar dener misin?");
                        }
                      })
                      .finally(() => setGooglePending(false));
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#111113] text-xs font-semibold hover:bg-[#F2EFEB] transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>{googlePending ? "Bağlanılıyor..." : "Google ile Giriş Yap"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs font-medium text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#9E7358]" />
                  <span>Giriş Yap</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-xs font-semibold text-[#F7F1EB] hover:bg-[#664330] transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Profil Oluştur</span>
                </button>
              </div>
              {googleError && (
                <p className="text-[11px] text-[#E8C5B0] max-w-sm sm:text-right">
                  {googleError}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
          <div className="p-4 rounded-lg bg-[#050506] border border-white/[0.06]">
            <div className="text-xs text-[#8E929C] mb-1">
              Toplam Dinleme Süresi
            </div>
            <div className="text-xl font-bold font-mono-tabular text-white">
              {formatListeningDuration(stats.totalSeconds)}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#050506] border border-white/[0.06]">
            <div className="text-xs text-[#8E929C] mb-1">
              Dinlenen Farklı Parça
            </div>
            <div className="text-xl font-bold font-mono-tabular text-white">
              {stats.playedTrackIds.length}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#050506] border border-white/[0.06]">
            <div className="text-xs text-[#8E929C] mb-1">
              En Çok Dinlenen Grup
            </div>
            <div className="text-base font-semibold text-white truncate">
              {topArtists[0]?.[0] ?? "Henüz yok"}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#050506] border border-white/[0.06]">
            <div className="text-xs text-[#8E929C] mb-1">Baskın Ruh Hali</div>
            <div className="text-base font-semibold text-white truncate">
              {topMood}
            </div>
          </div>
        </div>
      </div>

      {/* Armalar Bölümü */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Armalar</h2>
          <span className="text-xs font-mono-tabular text-[#8E929C]">
            Kazanılan Arma: {unlockedCount} / {badges.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {badges.map((badge) => {
            const unlocked = badge.current >= badge.target;
            const pct = Math.min(100, Math.round((badge.current / badge.target) * 100));
            const Icon = badge.icon;

            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 transition-colors ${
                  unlocked
                    ? "border-[#7A523B]/70 bg-[#140F0C]"
                    : "border-white/[0.07] bg-[#070709] opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center border ${
                      unlocked
                        ? "bg-[#523526] border-[#7D553F] text-[#F7F1EB]"
                        : "bg-white/[0.03] border-white/10 text-[#6E737E]"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      unlocked ? "text-[#B5896D]" : "text-[#6E737E]"
                    }`}
                  >
                    {unlocked ? "Kazanıldı" : `%${pct}`}
                  </span>
                </div>

                <h3 className="text-sm font-semibold text-white">
                  {badge.title}
                </h3>
                <p className="text-xs text-[#8E929C] mt-1 leading-relaxed">
                  {badge.description}
                </p>

                <div className="mt-3 pt-2.5 border-t border-white/[0.06]">
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#7A523B] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#7D828D] mt-1.5">
                    {badge.unit === "sec"
                      ? `${formatListeningDuration(
                          Math.min(badge.current, badge.target)
                        )} / ${formatListeningDuration(badge.target)}`
                      : `${Math.min(badge.current, badge.target)} / ${
                          badge.target
                        }`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* En Çok Dinlenen Parçalar ve Sanatçılar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">
            En Çok Dinlenen Parçaların
          </h2>

          {topTracks.length === 0 ? (
            <p className="text-xs text-[#8E929C] py-6">
              Henüz dinleme kaydın oluşmadı. Bir şarkı çaldığında süreler
              burada birikecek.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {topTracks.map(({ track, sec }, idx) => (
                <div
                  key={track.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono-tabular text-[#7D828D] w-5">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <CoverArt
                      src={track.coverUrl}
                      title={track.title}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="text-sm font-medium text-white hover:text-[#B5896D] truncate block text-left"
                      >
                        {track.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectArtist(track.artist)}
                        className="text-xs text-[#8E929C] hover:text-white truncate block"
                      >
                        {track.artist}
                      </button>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#B5896D] shrink-0">
                    {formatListeningDuration(sec)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">
            En Çok Dinlenen Sanatçılar ve Gruplar
          </h2>

          {topArtists.length === 0 ? (
            <p className="text-xs text-[#8E929C] py-6">
              Dinlediğin grup ve sanatçıların toplam süreleri burada listelenir.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {topArtists.map(([artist, sec], idx) => (
                <div
                  key={artist}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono-tabular text-[#7D828D] w-5">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectArtist(artist)}
                      className="text-sm font-medium text-white hover:text-[#B5896D] truncate text-left"
                    >
                      {artist}
                    </button>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#B5896D] shrink-0">
                    {formatListeningDuration(sec)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
