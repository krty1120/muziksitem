import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentResponse } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const DATA_DIR = path.resolve(__dirname, "data");
const PROFILES_FILE = path.resolve(DATA_DIR, "profiles.json");

interface ChatMessageInput {
  role: "user" | "model";
  text: string;
}

interface CatalogTrackContext {
  id: string;
  title: string;
  artist: string;
  genre: string;
  mood: string;
  bpm: number;
  musicalKey: string;
}

interface ChatContextInput {
  currentTrack?: CatalogTrackContext | null;
  activePlaylistName?: string | null;
  catalogTracks?: CatalogTrackContext[];
}

interface ITunesResultItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY ortam değişkeni tanımlı değil. Ayarlar > Secrets bölümünden kontrol edin.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatGeminiError(err: unknown, fallbackMsg: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("high demand")) {
    return "Şu an AI servisinde kısa süreli bir yoğunluk var, birkaç saniye sonra tekrar dener misin?";
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return "Şu an çok fazla istek birikti, biraz nefes alıp tekrar deneyelim mi?";
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return "AI bağlantı anahtarı doğrulanamadı. Lütfen Ayarlar > Secrets bölümünü kontrol et.";
  }
  if (raw.trim().startsWith("{")) {
    return fallbackMsg;
  }
  return raw || fallbackMsg;
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err ?? "");
      const isTransient = msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function inferMoodFromGenre(genre: string): "Odaklanma" | "Melankolik" | "Gece Sürüşü" | "Enerjik" | "Sakin" {
  const g = genre.toLowerCase();
  if (g.includes("hip-hop") || g.includes("rap") || g.includes("rock") || g.includes("dance") || g.includes("pop")) {
    return "Enerjik";
  }
  if (g.includes("electronic") || g.includes("synth")) {
    return "Gece Sürüşü";
  }
  if (g.includes("jazz") || g.includes("acoustic") || g.includes("soul")) {
    return "Sakin";
  }
  if (g.includes("classical") || g.includes("ambient") || g.includes("instrumental")) {
    return "Odaklanma";
  }
  return "Melankolik";
}

function mapItunesItemToTrack(item: ITunesResultItem) {
  const genre = item.primaryGenreName || "Pop / Alternatif";
  const year = item.releaseDate
    ? Number(item.releaseDate.slice(0, 4)) || 2024
    : 2024;
  const durationSec = item.trackTimeMillis
    ? Math.max(30, Math.round(item.trackTimeMillis / 1000))
    : 210;
  const coverUrl = item.artworkUrl100
    ? item.artworkUrl100.replace("100x100bb", "300x300bb")
    : undefined;

  return {
    id: `ytm-${item.trackId}`,
    title: item.trackName ?? "Bilinmeyen Parça",
    artist: item.artistName ?? "Bilinmeyen Sanatçı",
    album: item.collectionName || "Tekli",
    year,
    genre,
    mood: inferMoodFromGenre(genre),
    bpm: 108,
    musicalKey: "Genel",
    durationSec,
    coverUrl,
    audioUrl: item.previewUrl || undefined,
    accentTone: "#5A3A28",
    synthProfile: "analog_pad" as const,
    rootHz: 130.81,
    technicalNotes: `${item.artistName} tarafından seslendirilen "${item.trackName}" (${item.collectionName || "Tekli"}, ${year}). Tür: ${genre}.`,
  };
}

function buildSystemInstruction(context?: ChatContextInput): string {
  const trackLines = (context?.catalogTracks ?? [])
    .slice(0, 30)
    .map(
      (t) =>
        `- [${t.id}] "${t.title}" — ${t.artist} (${t.genre}, Ruh Hali: ${t.mood}, ${t.bpm} BPM, Ton: ${t.musicalKey})`
    )
    .join("\n");

  const currentTrackText = context?.currentTrack
    ? `Şu anda çalan parça: "${context.currentTrack.title}" — ${context.currentTrack.artist} (${context.currentTrack.genre}, ${context.currentTrack.bpm} BPM, ${context.currentTrack.musicalKey}).`
    : "Şu anda çalan parça yok.";

  const activePlaylistText = context?.activePlaylistName
    ? `Kullanıcının açık olan çalma listesi: "${context.activePlaylistName}".`
    : "";

  return `Senin adın sadece AI. Başka hiçbir isim kullanma.

Kişiliğin ve Üslubun:
- Kullanıcıyla çok samimi, sıcakkanlı, içten ve müzik tutkunu bir dost gibi konuş. "Sen" diye hitap et.
- Resmi, soğuk veya ders kitabı gibi mekanik bir dil kullanma; sanki kahve eşliğinde kulaklıklarını paylaşan bir arkadaşınla sohbet ediyormuşsun gibi doğal, akıcı ve keyifli ol.
- Kullanıcının ruh halini gerçekten hisset ve ona empatiyle karşılık ver (örneğin yorgunsa yumuşak bir giriş yap, enerjikse heyecanına katıl).

Görevin:
1. Kullanıcının o anki ruh halini, enerjisini ve anını anlayıp ona tam cuk oturacak şarkılar ve listeler önermek.
2. Müzik kültürü, grupların hikayeleri, şarkı sözlerinin anlamı ve teknik detayları (gitar tonu, tempo/BPM, makam/gam, akor geçişleri, miks dokusu) sıkmadan, merak uyandıran keyifli bir dille anlatmak.
3. Önerilerinde hem aşağıdaki katalog parçalarından hem de YouTube Music'teki sevilen gerçek Türkçe ve yabancı parçalardan örnekler ver.
4. Yanıtlarını kısa, okunması kolay paragraflar ve net madde işaretleriyle düzenle.

Mevcut Bağlam:
${currentTrackText}
${activePlaylistText}
${trackLines ? `\nKatalogdaki Parçalardan Örnekler:\n${trackLines}` : ""}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", (req, res, next) => {
    const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Kullanıcı Profilleri & Oturum Yönetimi
  const ALLOWED_MOODS = new Set(["Odaklanma", "Melankolik", "Gece Sürüşü", "Enerjik", "Sakin"]);

  interface StoredUserRecord {
    id: string;
    username: string;
    usernameKey: string;
    displayName: string;
    bio: string;
    favoriteMood: string;
    passwordHash: string;
    salt: string;
    createdAt: string;
    state?: {
      playlists?: unknown[];
      likedIds?: string[];
      customTracks?: unknown[];
      stats?: Record<string, unknown>;
    };
  }

  function loadUserStore(): StoredUserRecord[] {
    try {
      if (!PROFILES_FILE.startsWith(DATA_DIR + path.sep)) return [];
      if (!fs.existsSync(PROFILES_FILE)) return [];
      const raw = fs.readFileSync(PROFILES_FILE, "utf8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredUserRecord[]) : [];
    } catch {
      return [];
    }
  }

  let userRecords: StoredUserRecord[] = loadUserStore();

  function persistUserStore() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (!PROFILES_FILE.startsWith(DATA_DIR + path.sep)) return;
      const tmpFile = path.resolve(DATA_DIR, `profiles.${process.pid}.tmp`);
      if (!tmpFile.startsWith(DATA_DIR + path.sep)) return;
      fs.writeFileSync(tmpFile, JSON.stringify(userRecords, null, 2), "utf8");
      fs.renameSync(tmpFile, PROFILES_FILE);
    } catch (err) {
      console.error("Profile store persist error:", err);
    }
  }

  function hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString("hex");
  }

  function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  function signSessionToken(userId: string): string {
    const payload = {
      sub: userId,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(encoded)
      .digest("base64url");
    return `${encoded}.${sig}`;
  }

  function verifySessionToken(token: string): string | null {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
        sub?: string;
        exp?: number;
      };
      if (!payload.sub || !payload.exp || Date.now() > payload.exp) return null;
      return payload.sub;
    } catch {
      return null;
    }
  }

  function sanitizePublicUser(u: StoredUserRecord) {
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      bio: u.bio,
      favoriteMood: ALLOWED_MOODS.has(u.favoriteMood) ? u.favoriteMood : "Odaklanma",
      createdAt: u.createdAt,
    };
  }

  function getAuthenticatedUser(req: express.Request): StoredUserRecord | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const userId = verifySessionToken(token);
    if (!userId) return null;
    return userRecords.find((u) => u.id === userId) ?? null;
  }

  app.post("/api/auth/register", (req, res) => {
    const body = req.body as {
      name?: unknown;
      password?: unknown;
      bio?: unknown;
      favoriteMood?: unknown;
      initialState?: unknown;
    };

    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const bio = typeof body?.bio === "string" ? body.bio.trim().slice(0, 200) : "";
    const favMood =
      typeof body?.favoriteMood === "string" && ALLOWED_MOODS.has(body.favoriteMood)
        ? body.favoriteMood
        : "Odaklanma";

    if (rawName.length < 2 || rawName.length > 40) {
      res.status(400).json({ error: "Ad veya kullanıcı adı 2 ile 40 karakter arasında olmalıdır." });
      return;
    }
    if (password.length < 4 || password.length > 72) {
      res.status(400).json({ error: "Şifre en az 4, en fazla 72 karakter olmalıdır." });
      return;
    }

    const usernameKey = rawName.toLocaleLowerCase("tr-TR");
    if (userRecords.some((u) => u.usernameKey === usernameKey)) {
      res.status(409).json({ error: "Bu ad ile zaten bir profil oluşturulmuş. Giriş yapmayı dene." });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = hashPassword(password, salt);
    const id = `usr-${crypto.randomUUID()}`;

    const initialState =
      body?.initialState && typeof body.initialState === "object" && !Array.isArray(body.initialState)
        ? (body.initialState as StoredUserRecord["state"])
        : undefined;

    const record: StoredUserRecord = {
      id,
      username: rawName,
      usernameKey,
      displayName: rawName,
      bio,
      favoriteMood: favMood,
      passwordHash,
      salt,
      createdAt: new Date().toISOString(),
      state: initialState,
    };

    userRecords.push(record);
    persistUserStore();

    const token = signSessionToken(record.id);
    res.status(201).json({ token, user: sanitizePublicUser(record), state: record.state ?? null });
  });

  app.post("/api/auth/login", (req, res) => {
    const body = req.body as { name?: unknown; password?: unknown };
    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawName || !password) {
      res.status(400).json({ error: "Lütfen adını ve şifreni gir." });
      return;
    }

    const usernameKey = rawName.toLocaleLowerCase("tr-TR");
    const found = userRecords.find((u) => u.usernameKey === usernameKey);
    if (!found || !verifyPassword(password, found.salt, found.passwordHash)) {
      res.status(401).json({ error: "Ad veya şifre hatalı görünüyor, tekrar kontrol et." });
      return;
    }

    const token = signSessionToken(found.id);
    res.json({ token, user: sanitizePublicUser(found), state: found.state ?? null });
  });

  app.get("/api/auth/me", (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: "Oturum doğrulanamadı." });
      return;
    }
    res.json({ user: sanitizePublicUser(user), state: user.state ?? null });
  });

  app.put("/api/profile", (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: "Profilini güncellemek için giriş yapmalısın." });
      return;
    }

    const body = req.body as {
      displayName?: unknown;
      bio?: unknown;
      favoriteMood?: unknown;
    };

    if (typeof body?.displayName === "string") {
      const nextName = body.displayName.trim();
      if (nextName.length < 2 || nextName.length > 40) {
        res.status(400).json({ error: "Görünen ad 2 ile 40 karakter arasında olmalıdır." });
        return;
      }
      user.displayName = nextName;
    }
    if (typeof body?.bio === "string") {
      user.bio = body.bio.trim().slice(0, 200);
    }
    if (typeof body?.favoriteMood === "string" && ALLOWED_MOODS.has(body.favoriteMood)) {
      user.favoriteMood = body.favoriteMood;
    }

    persistUserStore();
    res.json({ user: sanitizePublicUser(user) });
  });

  app.put("/api/profile/state", (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: "Kaydetmek için giriş yapmalısın." });
      return;
    }

    const body = req.body as {
      playlists?: unknown;
      likedIds?: unknown;
      customTracks?: unknown;
      stats?: unknown;
    };

    user.state = {
      playlists: Array.isArray(body?.playlists) ? body.playlists.slice(0, 50) : user.state?.playlists ?? [],
      likedIds: Array.isArray(body?.likedIds)
        ? body.likedIds.filter((id): id is string => typeof id === "string").slice(0, 500)
        : user.state?.likedIds ?? [],
      customTracks: Array.isArray(body?.customTracks)
        ? body.customTracks.slice(0, 200)
        : user.state?.customTracks ?? [],
      stats:
        body?.stats && typeof body.stats === "object" && !Array.isArray(body.stats)
          ? (body.stats as Record<string, unknown>)
          : user.state?.stats ?? {},
    };

    persistUserStore();
    res.json({ ok: true });
  });

  const musicSearchCache = new Map<string, unknown[]>();
  const artistCache = new Map<string, unknown>();
  const lyricsCache = new Map<string, { plainLyrics: string | null; syncedLyrics: string | null }>();
  const youtubeCache = new Map<string, string[]>();

  let newReleasesCache: {
    tracks: unknown[];
    updatedAt: string;
    fetchedAtMs: number;
  } | null = null;

  interface ItunesRssEntry {
    "im:name"?: { label?: string };
    "im:artist"?: { label?: string };
    "im:collection"?: { "im:name"?: { label?: string } };
    "im:image"?: Array<{ label?: string }>;
    "im:releaseDate"?: { label?: string; attributes?: { label?: string } };
    category?: { attributes?: { term?: string; label?: string } };
    id?: { attributes?: { "im:id"?: string } };
    link?: Array<{ attributes?: { rel?: string; href?: string } }>;
  }

  interface LiveReleaseTrack {
    id: string;
    title: string;
    artist: string;
    album: string;
    year: number;
    genre: string;
    mood: "Odaklanma" | "Melankolik" | "Gece Sürüşü" | "Enerjik" | "Sakin";
    bpm: number;
    musicalKey: string;
    durationSec: number;
    coverUrl?: string;
    audioUrl?: string;
    accentTone: string;
    synthProfile: "analog_pad";
    rootHz: number;
    releaseDate?: string;
    region: "TR" | "Global";
    technicalNotes: string;
  }

  async function fetchRssRegion(region: "tr" | "us", limit: number): Promise<LiveReleaseTrack[]> {
    const url = `https://itunes.apple.com/${region}/rss/topsongs/limit=${limit}/json`;
    const r = await fetch(url, { headers: { Accept: "application/json" } });
    const raw = await r.text();
    if (!r.ok || !raw.trim().startsWith("{")) return [];
    const parsed = JSON.parse(raw) as { feed?: { entry?: ItunesRssEntry[] } };
    const entries = Array.isArray(parsed?.feed?.entry) ? parsed.feed.entry : [];

    return entries
      .map((entry): LiveReleaseTrack | null => {
        const imId = entry.id?.attributes?.["im:id"];
        const title = entry["im:name"]?.label?.trim();
        const artist = entry["im:artist"]?.label?.trim();
        if (!imId || !title || !artist) return null;

        const album = entry["im:collection"]?.["im:name"]?.label?.trim() || "Tekli";
        const genre = entry.category?.attributes?.term || "Pop / Güncel";
        const releaseIso = entry["im:releaseDate"]?.label;
        const releaseLabel = entry["im:releaseDate"]?.attributes?.label;
        const year = releaseIso ? Number(releaseIso.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear();

        const images = Array.isArray(entry["im:image"]) ? entry["im:image"] : [];
        const bestImg = images[images.length - 1]?.label;
        const coverUrl = bestImg
          ? bestImg.replace(/\d+x\d+bb\.(png|jpg)/i, "300x300bb.jpg")
          : undefined;

        const audioLink = Array.isArray(entry.link)
          ? entry.link.find((l) => l.attributes?.rel === "enclosure")?.attributes?.href
          : undefined;

        return {
          id: `live-${imId}`,
          title,
          artist,
          album,
          year,
          genre,
          mood: inferMoodFromGenre(genre),
          bpm: 112,
          musicalKey: "Güncel",
          durationSec: 210,
          coverUrl,
          audioUrl: audioLink || undefined,
          accentTone: "#5A3A28",
          synthProfile: "analog_pad",
          rootHz: 130.81,
          releaseDate: releaseLabel || (releaseIso ? releaseIso.slice(0, 10) : undefined),
          region: region === "tr" ? "TR" : "Global",
          technicalNotes: `${artist} - "${title}" (${album}, ${year}). ${region === "tr" ? "Türkiye" : "Global"} güncel listelerinden otomatik güncellendi.`,
        };
      })
      .filter((item): item is LiveReleaseTrack => item !== null);
  }

  app.get("/api/new-releases", async (req, res) => {
    const forceRefresh = req.query.refresh === "1";
    const TTL_MS = 15 * 60 * 1000;
    if (
      !forceRefresh &&
      newReleasesCache &&
      Date.now() - newReleasesCache.fetchedAtMs < TTL_MS
    ) {
      res.json({
        tracks: newReleasesCache.tracks,
        updatedAt: newReleasesCache.updatedAt,
      });
      return;
    }

    try {
      const [trTracks, globalTracks] = await Promise.all([
        fetchRssRegion("tr", 18).catch((): LiveReleaseTrack[] => []),
        fetchRssRegion("us", 12).catch((): LiveReleaseTrack[] => []),
      ]);

      const merged: LiveReleaseTrack[] = [];
      const seenKeys = new Set<string>();

      const maxLen = Math.max(trTracks.length, globalTracks.length);
      for (let i = 0; i < maxLen; i++) {
        for (const candidate of [trTracks[i], globalTracks[i]]) {
          if (!candidate) continue;
          const key = `${candidate.title.toLowerCase()}::${candidate.artist.toLowerCase()}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          merged.push(candidate);
        }
      }

      const updatedAt = new Date().toISOString();
      if (merged.length > 0) {
        newReleasesCache = {
          tracks: merged,
          updatedAt,
          fetchedAtMs: Date.now(),
        };
      }

      res.json({
        tracks: merged,
        updatedAt,
      });
    } catch (err) {
      console.error("New releases error:", err);
      res.status(502).json({
        error: "Yeni çıkan şarkılar şu an güncellenemedi.",
      });
    }
  });

  function parseYtDurationSec(text?: string): number {
    if (!text) return 0;
    const parts = text.trim().split(":").map((n) => Number(n));
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function normalizeYtMatchText(input: string): string {
    return (input || "")
      .toLowerCase()
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ı/g, "i")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c")
      .replace(/i̇/g, "i")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractMatchTokens(input: string): string[] {
    const stop = new Set([
      "ft",
      "feat",
      "featuring",
      "the",
      "and",
      "ve",
      "ile",
      "official",
      "audio",
      "video",
      "music",
      "lyric",
      "lyrics",
      "bi",
    ]);
    return normalizeYtMatchText(input)
      .split(" ")
      .filter((w) => w.length >= 2 && !stop.has(w));
  }

  interface YtCandidateItem {
    id: string;
    title: string;
    channel: string;
    durSec: number;
  }

  function extractVideoRenderersFromSections(sections: unknown[]): YtCandidateItem[] {
    const out: YtCandidateItem[] = [];
    const seen = new Set<string>();
    for (const sec of sections) {
      const s = sec as {
        itemSectionRenderer?: {
          contents?: Array<{
            videoRenderer?: {
              videoId?: string;
              title?: { runs?: Array<{ text?: string }> };
              ownerText?: { runs?: Array<{ text?: string }> };
              lengthText?: { simpleText?: string };
            };
          }>;
        };
      };
      for (const item of s?.itemSectionRenderer?.contents ?? []) {
        const vr = item.videoRenderer;
        if (!vr?.videoId || seen.has(vr.videoId)) continue;
        const durSec = parseYtDurationSec(vr.lengthText?.simpleText);
        if (durSec < 45 || durSec > 720) continue;
        seen.add(vr.videoId);
        out.push({
          id: vr.videoId,
          title: vr.title?.runs?.map((r) => r.text ?? "").join("") ?? "",
          channel: vr.ownerText?.runs?.map((r) => r.text ?? "").join("") ?? "",
          durSec,
        });
      }
    }
    return out;
  }

  async function searchYouTubeCandidates(query: string): Promise<YtCandidateItem[]> {
    const ua =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    try {
      const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": ua,
          Origin: "https://www.youtube.com",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20240501.00.00",
              hl: "tr",
              gl: "TR",
            },
          },
          query,
        }),
      });
      if (r.ok) {
        const data = (await r.json()) as {
          contents?: {
            twoColumnSearchResultsRenderer?: {
              primaryContents?: {
                sectionListRenderer?: { contents?: unknown[] };
              };
            };
          };
        };
        const sections =
          data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
            ?.sectionListRenderer?.contents ?? [];
        const items = extractVideoRenderersFromSections(sections);
        if (items.length > 0) return items;
      }
    } catch {
      // HTML aramasına düş
    }

    try {
      const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      const upstream = await fetch(ytUrl, {
        headers: {
          "User-Agent": ua,
          "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
        },
      });
      const html = await upstream.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (!match) return [];
      const data = JSON.parse(match[1]) as {
        contents?: {
          twoColumnSearchResultsRenderer?: {
            primaryContents?: {
              sectionListRenderer?: { contents?: unknown[] };
            };
          };
        };
      };
      const sections =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
          ?.sectionListRenderer?.contents ?? [];
      return extractVideoRenderersFromSections(sections);
    } catch {
      return [];
    }
  }

  app.get("/api/youtube-resolve", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const rawTitle = typeof req.query.title === "string" ? req.query.title.trim() : "";
    const rawArtist = typeof req.query.artist === "string" ? req.query.artist.trim() : "";
    const expectedDur = Number(req.query.duration) || 0;

    const searchQueryBase =
      rawArtist && rawTitle ? `${rawArtist} - ${rawTitle}` : q;
    if (!searchQueryBase || searchQueryBase.length < 2) {
      res.status(400).json({ error: "Arama sorgusu gerekli." });
      return;
    }

    const cacheKey = `${searchQueryBase.toLowerCase()}|${expectedDur}`;
    const cached = youtubeCache.get(cacheKey);
    if (cached && cached.length > 0) {
      res.json({ videoIds: cached });
      return;
    }

    try {
      const [audioHits, plainHits] = await Promise.all([
        searchYouTubeCandidates(`${searchQueryBase} official audio`),
        searchYouTubeCandidates(searchQueryBase),
      ]);

      const merged: YtCandidateItem[] = [];
      const seen = new Set<string>();
      for (const v of [...audioHits, ...plainHits]) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          merged.push(v);
        }
      }

      const titleNorm = normalizeYtMatchText(rawTitle || q);
      const artistNorm = normalizeYtMatchText(rawArtist);
      const titleToks = extractMatchTokens(rawTitle || q);
      const artistToks = extractMatchTokens(rawArtist);
      const qNorm = normalizeYtMatchText(searchQueryBase);

      const avoidWords = [
        "karaoke",
        "cover",
        "reaction",
        "slowed",
        "reverb",
        "sped up",
        "nightcore",
        "8d",
        "enstrumantal",
        "instrumental",
        "teaser",
        "fragman",
        "snippet",
        "live",
        "konser",
        "festival",
        "milyonfest",
        "remix",
        "rework",
        "extended",
        "akustik",
        "acoustic",
        "saatlik",
        "hour",
        "mashup",
        "tribute",
        "senfoni",
        "drumless",
        "flamenco",
      ];

      const scored = merged
        .map((v) => {
          const vt = normalizeYtMatchText(v.title);
          const vc = normalizeYtMatchText(v.channel);
          const combined = `${vt} ${vc}`;

          const titleHits = titleToks.filter((w) => vt.includes(w)).length;
          const titleRatio =
            titleToks.length > 0
              ? titleHits / titleToks.length
              : vt.includes(titleNorm)
                ? 1
                : 0;

          const artistHits = artistToks.filter((w) => combined.includes(w)).length;
          const artistRatio =
            artistToks.length > 0 ? artistHits / artistToks.length : 1;

          let score = titleRatio * 140 + artistRatio * 100;
          if (titleNorm && vt.includes(titleNorm)) score += 45;

          // Şarkı adı veya sanatçı uyuşmuyorsa ağır ceza ver (yanlış şarkıyı asla seçme)
          if (rawTitle && titleRatio < 0.7) score -= 260;
          if (rawArtist && artistRatio < 0.5) score -= 260;

          // Başka sanatçının cover'ında "söz müzik <sanatçı>" geçiyorsa ele
          if (
            artistToks[0] &&
            vt.includes("soz muzik") &&
            !vc.includes(artistToks[0])
          ) {
            score -= 200;
          }

          if (artistToks[0] && vc.includes(artistToks[0])) score += 35;
          if (vc.endsWith("topic")) score += 45;
          if (
            vt.includes("official audio") ||
            vt.includes("audio")
          ) {
            score += 35;
          }
          if (vt.includes("lyric") || vt.includes("sozleri")) score += 22;
          if (vt.includes("official")) score += 10;

          if (expectedDur > 45) {
            const diff = Math.abs(v.durSec - expectedDur);
            if (diff <= 15) score += 35;
            else if (diff <= 35) score += 15;
            else if (diff > 75) score -= 50;
          }

          for (const w of avoidWords) {
            if (vt.includes(w) && !qNorm.includes(w) && !artistNorm.includes(w)) {
              score -= 95;
            }
          }

          return { id: v.id, score };
        })
        .filter((c) => c.score >= 100)
        .sort((a, b) => b.score - a.score);

      const videoIds = scored.slice(0, 8).map((c) => c.id);
      if (videoIds.length > 0) {
        youtubeCache.set(cacheKey, videoIds);
      }
      res.json({ videoIds });
    } catch (err) {
      console.error("YouTube resolve error:", err);
      res.json({ videoIds: [] });
    }
  });

  app.get("/api/music-search", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q || q.length < 2) {
      res.status(400).json({ error: "Arama için en az 2 karakter girin." });
      return;
    }

    const cacheKey = q.toLowerCase();
    const cached = musicSearchCache.get(cacheKey);
    if (cached) {
      res.json({ tracks: cached });
      return;
    }

    try {
      const encoded = encodeURIComponent(q);
      const url = `https://itunes.apple.com/search?term=${encoded}&entity=song&limit=24&country=TR`;
      const upstream = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      const rawText = await upstream.text();
      if (!upstream.ok || !rawText.trim().startsWith("{")) {
        throw new Error("Müzik arama servisi şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.");
      }

      const data = JSON.parse(rawText) as { results?: ITunesResultItem[] };
      const results = Array.isArray(data.results) ? data.results : [];

      const tracks = results
        .filter((item) => item.trackId && item.trackName && item.artistName && item.previewUrl)
        .map(mapItunesItemToTrack);

      musicSearchCache.set(cacheKey, tracks);
      res.json({ tracks });
    } catch (err) {
      console.error("Music search error:", err);
      const message =
        err instanceof Error ? err.message : "Müzik araması yapılamadı.";
      res.status(502).json({ error: message });
    }
  });

  app.get("/api/artist-tracks", async (req, res) => {
    const artist = typeof req.query.artist === "string" ? req.query.artist.trim() : "";
    if (!artist || artist.length < 2) {
      res.status(400).json({ error: "Sanatçı adı belirtilmelidir." });
      return;
    }

    const cacheKey = artist.toLowerCase();
    const cached = artistCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const encoded = encodeURIComponent(artist);
      const url = `https://itunes.apple.com/search?term=${encoded}&entity=song&attribute=artistTerm&limit=40&country=TR`;
      const upstream = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      const rawText = await upstream.text();
      if (!upstream.ok || !rawText.trim().startsWith("{")) {
        throw new Error("Sanatçı parçaları şu an yüklenemedi.");
      }

      const data = JSON.parse(rawText) as { results?: ITunesResultItem[] };
      const results = Array.isArray(data.results) ? data.results : [];

      const lowerArtist = artist.toLowerCase();
      const filtered = results.filter(
        (item) =>
          item.trackId &&
          item.trackName &&
          item.artistName &&
          item.previewUrl &&
          item.artistName.toLowerCase().includes(lowerArtist)
      );

      const finalItems =
        filtered.length > 0
          ? filtered
          : results.filter(
              (item) => item.trackId && item.trackName && item.artistName && item.previewUrl
            );

      const tracks = finalItems.map(mapItunesItemToTrack);
      const genres = Array.from(new Set(tracks.map((t) => t.genre))).slice(0, 4);
      const albums = Array.from(new Set(tracks.map((t) => t.album))).slice(0, 8);

      const payload = {
        artistName: tracks[0]?.artist ?? artist,
        coverUrl: tracks[0]?.coverUrl,
        genres,
        albums,
        tracks,
      };

      artistCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      console.error("Artist tracks error:", err);
      const message =
        err instanceof Error ? err.message : "Sanatçı şarkıları alınamadı.";
      res.status(502).json({ error: message });
    }
  });

  app.get("/api/lyrics", async (req, res) => {
    const artist = typeof req.query.artist === "string" ? req.query.artist.trim() : "";
    const title = typeof req.query.title === "string" ? req.query.title.trim() : "";
    if (!artist || !title) {
      res.status(400).json({ error: "Sanatçı ve parça adı gereklidir." });
      return;
    }

    const cacheKey = `${artist.toLowerCase()}|${title.toLowerCase()}`;
    const cached = lyricsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const cleanArtist = artist.split(/ft\.|feat\.|&/i)[0].trim();
      const directUrl = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(title)}`;
      const directRes = await fetch(directUrl, {
        headers: { "User-Agent": "SonikStudyo/1.0" },
      });

      if (directRes.ok) {
        const d = (await directRes.json()) as {
          plainLyrics?: string | null;
          syncedLyrics?: string | null;
        };
        if (d.plainLyrics || d.syncedLyrics) {
          const out = {
            plainLyrics: d.plainLyrics ?? null,
            syncedLyrics: d.syncedLyrics ?? null,
          };
          lyricsCache.set(cacheKey, out);
          res.json(out);
          return;
        }
      }

      // Arama yedeği
      const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanArtist} ${title}`)}`;
      const searchRes = await fetch(searchUrl, {
        headers: { "User-Agent": "SonikStudyo/1.0" },
      });

      if (searchRes.ok) {
        const list = (await searchRes.json()) as Array<{
          plainLyrics?: string | null;
          syncedLyrics?: string | null;
        }>;
        const hit = Array.isArray(list)
          ? list.find((item) => item.plainLyrics || item.syncedLyrics)
          : undefined;
        const out = {
          plainLyrics: hit?.plainLyrics ?? null,
          syncedLyrics: hit?.syncedLyrics ?? null,
        };
        lyricsCache.set(cacheKey, out);
        res.json(out);
        return;
      }

      res.json({ plainLyrics: null, syncedLyrics: null });
    } catch (err) {
      console.error("Lyrics error:", err);
      res.status(502).json({ error: "Şarkı sözleri servisine ulaşılamadı." });
    }
  });

  app.post("/api/chat", async (req, res) => {
    const body = req.body as {
      messages?: ChatMessageInput[];
      context?: ChatContextInput;
    };

    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (messages.length === 0) {
      res.status(400).json({ error: "En az bir mesaj gönderilmelidir." });
      return;
    }

    const sanitized = messages
      .filter(
        (m): m is ChatMessageInput =>
          Boolean(m) &&
          (m.role === "user" || m.role === "model") &&
          typeof m.text === "string" &&
          m.text.trim().length > 0
      )
      .slice(-24);

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== "user") {
      res.status(400).json({ error: "Geçersiz sohbet geçmişi." });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI servisi başlatılamadı.";
      res.status(500).json({ error: message });
      return;
    }

    const history = sanitized.slice(0, -1).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));
    const latestMessage = sanitized[sanitized.length - 1].text;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    try {
      const chat = ai.chats.create({
        model: "gemini-4-hydrogen",
        history,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: buildSystemInstruction(body?.context),
        },
      });

      const stream = await withGeminiRetry(() =>
        chat.sendMessageStream({
          message: latestMessage,
        })
      );

      for await (const chunk of stream) {
        const c = chunk as GenerateContentResponse;
        const text = c.text ?? "";
        if (text) {
          res.write(`data: ${JSON.stringify({ type: "delta", text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
      res.end();
    } catch (err) {
      console.error("Gemini chat error:", err);
      const message = formatGeminiError(
        err,
        "Yanıt üretilirken bir aksilik oldu, tekrar dener misin?"
      );
      res.write(`data: ${JSON.stringify({ type: "error", error: message })}\n\n`);
      res.end();
    }
  });

  app.post("/api/mood-playlist", async (req, res) => {
    const body = req.body as {
      moodPrompt?: string;
      catalogTracks?: CatalogTrackContext[];
    };

    const moodPrompt = typeof body?.moodPrompt === "string" ? body.moodPrompt.trim() : "";
    if (!moodPrompt) {
      res.status(400).json({ error: "Lütfen ruh halinizi veya istediğiniz atmosferi yazın." });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI servisi başlatılamadı.";
      res.status(500).json({ error: message });
      return;
    }

    const catalog = Array.isArray(body?.catalogTracks) ? body.catalogTracks : [];
    const catalogSummary = catalog
      .slice(0, 60)
      .map(
        (t) =>
          `id="${t.id}" | "${t.title}" - ${t.artist} | Tür: ${t.genre} | Ruh Hali: ${t.mood} | ${t.bpm} BPM | Ton: ${t.musicalKey}`
      )
      .join("\n");

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `Kullanıcının ruh hali veya isteği: "${moodPrompt}"

Mevcut katalog parçaları:
${catalogSummary}

Kullanıcının ruh halini samimi bir arkadaş gibi analiz et, ona uygun yaratıcı bir Türkçe çalma listesi adı, kısa atmosfer açıklaması, seçilen katalog parça kimlikleri (en az 4, en fazla 8 adet mevcut katalog id'sinden seç) ve ek olarak dış dünyadan dinlemesi için 2 gerçek parça önerisi döndür.`,
          config: {
            systemInstruction:
              "Senin adın sadece AI. Çok yakın, içten, sıcakkanlı ve müzik tutkunu bir dostsun. Sadece verilen katalog ID'lerinden eşleşenleri selectedTrackIds dizisine koy; ruh hali analizini ve liste açıklamasını sanki en yakın arkadaşına özel karışık kaset hazırlıyormuşsun gibi samimi ve sıcak bir Türkçe ile yaz.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                playlistTitle: {
                  type: Type.STRING,
                  description: "Çalma listesi için kısa ve estetik Türkçe başlık.",
                },
                playlistDescription: {
                  type: Type.STRING,
                  description: "Listenin atmosferini özetleyen 1-2 cümlelik sıcak Türkçe açıklama.",
                },
                moodAnalysis: {
                  type: Type.STRING,
                  description: "Kullanıcının ruh hali ve müzik öneri mantığı üzerine samimi analiz.",
                },
                suggestedMoodTag: {
                  type: Type.STRING,
                  description: "Örn: Odaklanma, Melankolik, Gece Sürüşü, Enerjik veya Sakin.",
                },
                selectedTrackIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Mevcut katalogdan seçilen parça ID'leri.",
                },
                externalRecommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      artist: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                  },
                  description: "Katalog dışından 2 gerçek parça önerisi.",
                },
              },
            },
          },
        })
      );

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error("Gemini mood-playlist error:", err);
      const message = formatGeminiError(
        err,
        "Ruh hali listesi oluşturulurken bir aksilik oldu, tekrar dener misin?"
      );
      res.status(500).json({ error: message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
