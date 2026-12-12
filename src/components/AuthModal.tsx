import { useState, useEffect, FormEvent } from "react";
import { X, Eye, EyeOff, Loader2, UserPlus, LogIn } from "lucide-react";
import { TrackMood, UserProfile } from "../types";
import { apiUrl, fetchJsonSafe } from "../utils/api";

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  currentLocalState: {
    playlists: unknown[];
    likedIds: string[];
    customTracks: unknown[];
    stats: unknown;
  };
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onAuthSuccess: (payload: {
    token: string;
    user: UserProfile;
    state: {
      playlists?: unknown[];
      likedIds?: string[];
      customTracks?: unknown[];
      stats?: unknown;
    } | null;
    isNewUser: boolean;
  }) => void;
}

const MOOD_LIST: TrackMood[] = [
  "Odaklanma",
  "Melankolik",
  "Gece Sürüşü",
  "Enerjik",
  "Sakin",
];

export function AuthModal({
  open,
  initialMode = "login",
  currentLocalState,
  onClose,
  onGoogleSignIn,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [favoriteMood, setFavoriteMood] = useState<TrackMood>("Odaklanma");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setPassword("");
      setIsGoogleLoading(false);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleGoogleClick = async () => {
    if (isLoading || isGoogleLoading) return;
    setIsGoogleLoading(true);
    setError(null);
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      if (msg.includes("popup-closed-by-user") || msg.includes("cancelled-popup-request")) {
        setError("Google giriş penceresi kapatıldı. Devam etmek için tekrar deneyebilirsin.");
      } else if (msg.includes("popup-blocked")) {
        setError("Tarayıcın açılır pencereyi engelledi. İzin verip tekrar dene.");
      } else if (msg.includes("unauthorized-domain")) {
        setError(
          `Bu alan adı (${window.location.hostname}) Firebase'de yetkilendirilmemiş. Firebase Console -> Authentication -> Authorized domains listesine eklemelisin.`
        );
      } else {
        setError("Google ile giriş yapılırken bir sorun oluştu. Tekrar dener misin?");
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Adın en az 2 karakter olmalı.");
      return;
    }
    if (password.length < 4) {
      setError("Şifren en az 4 karakter olmalı.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const bodyPayload =
        mode === "register"
          ? {
              name: trimmedName,
              password,
              bio: bio.trim(),
              favoriteMood,
              initialState: currentLocalState,
            }
          : {
              name: trimmedName,
              password,
            };

      const res = await fetchJsonSafe<{
        token: string;
        user: UserProfile;
        state?: {
          playlists?: unknown[];
          likedIds?: string[];
          customTracks?: unknown[];
          stats?: unknown;
        } | null;
        error?: string;
      }>(apiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });

      if (res.isStaticMissing) {
        throw new Error(
          "Statik sitede (GitHub Pages) ad ve şifre ile giriş için sunucu gerekir. Hızlı ve kalıcı hesap için yukarıdaki 'Google ile Giriş Yap' butonunu kullanabilirsin."
        );
      }

      if (!res.ok || !res.data) {
        throw new Error(res.data?.error || "İşlem tamamlanamadı.");
      }

      onAuthSuccess({
        token: res.data.token,
        user: res.data.user,
        state: res.data.state ?? null,
        isNewUser: mode === "register",
      });
      setPassword("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bağlantı sırasında hata oluştu."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "login" ? "Giriş Yap" : "Profil Oluştur"}
        className="w-full max-w-md rounded-2xl border border-white/12 bg-[#08080A] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-white">
            {mode === "login" ? "Hesabına Giriş Yap" : "Yeni Profil Oluştur"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-[#8E929C] hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-5 space-y-4">
          <button
            type="button"
            onClick={() => void handleGoogleClick()}
            disabled={isGoogleLoading || isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-white text-[#111113] text-sm font-semibold hover:bg-[#F2EFEB] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            {isGoogleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#523526]" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            )}
            <span>
              {isGoogleLoading ? "Google ile bağlanılıyor..." : "Google ile Giriş Yap"}
            </span>
          </button>

          <div className="flex items-center gap-3">
            <span className="flex-1 h-px bg-white/[0.08]" />
            <span className="text-[11px] text-[#7D828D]">veya ad ve şifre ile</span>
            <span className="flex-1 h-px bg-white/[0.08]" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040405] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                mode === "login"
                  ? "bg-[#523526] text-[#F7F1EB]"
                  : "text-[#8E929C] hover:text-white"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Giriş Yap</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                mode === "register"
                  ? "bg-[#523526] text-[#F7F1EB]"
                  : "text-[#8E929C] hover:text-white"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Profil Oluştur</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 pt-4 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-500/30 bg-red-950/30 text-xs text-red-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="auth-name"
              className="block text-xs font-medium text-[#B8BCC6] mb-1.5"
            >
              Adın veya Kullanıcı Adın
            </label>
            <input
              id="auth-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn. Deniz Yılmaz"
              autoComplete="username"
              maxLength={40}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040405] border border-white/12 text-sm text-white placeholder:text-[#636874] focus:outline-none focus:border-[#7A523B]"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[#B8BCC6] mb-1.5"
            >
              Şifre
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="En az 4 karakter"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                maxLength={72}
                required
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#040405] border border-white/12 text-sm text-white placeholder:text-[#636874] focus:outline-none focus:border-[#7A523B]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E929C] hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {mode === "register" && (
            <>
              <div>
                <label
                  htmlFor="auth-mood"
                  className="block text-xs font-medium text-[#B8BCC6] mb-1.5"
                >
                  Favori Müzik Ruh Halin
                </label>
                <select
                  id="auth-mood"
                  value={favoriteMood}
                  onChange={(e) => setFavoriteMood(e.target.value as TrackMood)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040405] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7A523B]"
                >
                  {MOOD_LIST.map((m) => (
                    <option key={m} value={m} className="bg-[#08080A]">
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="auth-bio"
                  className="block text-xs font-medium text-[#B8BCC6] mb-1.5"
                >
                  Müzik Tarzın / Kısa Not (İsteğe bağlı)
                </label>
                <input
                  id="auth-bio"
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Gece sürüşleri, Türkçe rock ve sıcak kahve..."
                  maxLength={200}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040405] border border-white/12 text-sm text-white placeholder:text-[#636874] focus:outline-none focus:border-[#7A523B]"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === "login" ? "Giriş Yap" : "Profilimi Oluştur ve Gir"}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
