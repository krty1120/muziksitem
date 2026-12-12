import {
  ArtistProfileData,
  MoodPlaylistSuggestion,
  Track,
  TrackMood,
} from "../types";

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(
  /\/+$/,
  ""
);

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export async function fetchJsonSafe<T>(
  url: string,
  init?: RequestInit
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  isStaticMissing: boolean;
}> {
  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        status: res.status,
        data: null,
        isStaticMissing: res.status === 404 || res.status === 405 || res.ok,
      };
    }
    const data = (await res.json()) as T;
    return {
      ok: res.ok,
      status: res.status,
      data,
      isStaticMissing: false,
    };
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      throw err;
    }
    return {
      ok: false,
      status: 0,
      data: null,
      isStaticMissing: true,
    };
  }
}

function inferMoodFromGenre(genre: string): TrackMood {
  const g = genre.toLowerCase();
  if (
    g.includes("hip-hop") ||
    g.includes("rap") ||
    g.includes("rock") ||
    g.includes("dance") ||
    g.includes("pop")
  ) {
    return "Enerjik";
  }
  if (g.includes("electronic") || g.includes("synth")) {
    return "Gece Sürüşü";
  }
  if (g.includes("jazz") || g.includes("acoustic") || g.includes("soul")) {
    return "Sakin";
  }
  if (
    g.includes("classical") ||
    g.includes("ambient") ||
    g.includes("instrumental")
  ) {
    return "Odaklanma";
  }
  return "Melankolik";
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

function mapItunesItemToTrack(item: ITunesResultItem): Track {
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
    synthProfile: "analog_pad",
    rootHz: 130.81,
    technicalNotes: `${item.artistName} tarafından seslendirilen "${item.trackName}" (${item.collectionName || "Tekli"}, ${year}). Tür: ${genre}.`,
  };
}

export async function fetchMusicSearchWithFallback(
  query: string,
  signal?: AbortSignal
): Promise<Track[]> {
  const backend = await fetchJsonSafe<{ tracks?: Track[]; error?: string }>(
    apiUrl(`/api/music-search?q=${encodeURIComponent(query)}`),
    { signal }
  );
  if (backend.ok && Array.isArray(backend.data?.tracks)) {
    return backend.data.tracks;
  }
  if (!backend.isStaticMissing && backend.data?.error) {
    throw new Error(backend.data.error);
  }

  // Statik GitHub Pages ortamı için doğrudan CORS destekli iTunes Search fallback
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    query
  )}&entity=song&limit=24&country=TR`;
  const upstream = await fetch(url, { signal });
  if (!upstream.ok) {
    throw new Error("Çevrimiçi müzik araması şu an yanıt vermiyor.");
  }
  const data = (await upstream.json()) as { results?: ITunesResultItem[] };
  const results = Array.isArray(data.results) ? data.results : [];
  return results
    .filter(
      (item) =>
        item.trackId && item.trackName && item.artistName && item.previewUrl
    )
    .map(mapItunesItemToTrack);
}

interface ItunesRssEntry {
  "im:name"?: { label?: string };
  "im:artist"?: { label?: string };
  "im:collection"?: { "im:name"?: { label?: string } };
  "im:image"?: Array<{ label?: string }>;
  "im:releaseDate"?: { label?: string; attributes?: { label?: string } };
  category?: { attributes?: { term?: string } };
  id?: { attributes?: { "im:id"?: string } };
  link?: Array<{ attributes?: { rel?: string; href?: string } }>;
}

async function fetchItunesRssRegion(
  region: "tr" | "us",
  limit: number
): Promise<Track[]> {
  const res = await fetch(
    `https://itunes.apple.com/${region}/rss/topsongs/limit=${limit}/json`
  );
  if (!res.ok) return [];
  const parsed = (await res.json()) as {
    feed?: { entry?: ItunesRssEntry[] };
  };
  const entries = Array.isArray(parsed?.feed?.entry) ? parsed.feed.entry : [];

  return entries
    .map((entry): Track | null => {
      const imId = entry.id?.attributes?.["im:id"];
      const title = entry["im:name"]?.label?.trim();
      const artist = entry["im:artist"]?.label?.trim();
      if (!imId || !title || !artist) return null;

      const album = entry["im:collection"]?.["im:name"]?.label?.trim() || "Tekli";
      const genre = entry.category?.attributes?.term || "Pop / Güncel";
      const releaseIso = entry["im:releaseDate"]?.label;
      const releaseLabel = entry["im:releaseDate"]?.attributes?.label;
      const year = releaseIso
        ? Number(releaseIso.slice(0, 4)) || new Date().getFullYear()
        : new Date().getFullYear();
      const images = Array.isArray(entry["im:image"]) ? entry["im:image"] : [];
      const bestImg = images[images.length - 1]?.label;
      const coverUrl = bestImg
        ? bestImg.replace(/\d+x\d+bb\.(png|jpg)/i, "300x300bb.jpg")
        : undefined;
      const audioLink = Array.isArray(entry.link)
        ? entry.link.find((l) => l.attributes?.rel === "enclosure")?.attributes
            ?.href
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
        releaseDate:
          releaseLabel || (releaseIso ? releaseIso.slice(0, 10) : undefined),
        region: region === "tr" ? "TR" : "Global",
        technicalNotes: `${artist} - "${title}" (${album}, ${year}). ${
          region === "tr" ? "Türkiye" : "Global"
        } güncel listelerinden otomatik güncellendi.`,
      };
    })
    .filter((item): item is Track => item !== null);
}

export async function fetchNewReleasesWithFallback(
  forceRefresh = false
): Promise<{ tracks: Track[]; updatedAt: string }> {
  const backend = await fetchJsonSafe<{
    tracks?: Track[];
    updatedAt?: string;
  }>(apiUrl(forceRefresh ? "/api/new-releases?refresh=1" : "/api/new-releases"));

  if (backend.ok && Array.isArray(backend.data?.tracks)) {
    return {
      tracks: backend.data.tracks,
      updatedAt: backend.data.updatedAt || new Date().toISOString(),
    };
  }

  const [trTracks, globalTracks] = await Promise.all([
    fetchItunesRssRegion("tr", 18).catch((): Track[] => []),
    fetchItunesRssRegion("us", 12).catch((): Track[] => []),
  ]);

  const merged: Track[] = [];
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

  return {
    tracks: merged,
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchArtistTracksWithFallback(
  artistName: string
): Promise<ArtistProfileData> {
  const backend = await fetchJsonSafe<ArtistProfileData & { error?: string }>(
    apiUrl(`/api/artist-tracks?artist=${encodeURIComponent(artistName)}`)
  );
  if (backend.ok && backend.data && Array.isArray(backend.data.tracks)) {
    return backend.data;
  }
  if (!backend.isStaticMissing && backend.data?.error) {
    throw new Error(backend.data.error);
  }

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    artistName
  )}&entity=song&attribute=artistTerm&limit=40&country=TR`;
  const upstream = await fetch(url);
  if (!upstream.ok) {
    throw new Error("Sanatçı parçaları yüklenemedi.");
  }
  const data = (await upstream.json()) as { results?: ITunesResultItem[] };
  const results = Array.isArray(data.results) ? data.results : [];
  const lowerArtist = artistName.toLowerCase();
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
          (item) =>
            item.trackId && item.trackName && item.artistName && item.previewUrl
        );

  const tracks = finalItems.map(mapItunesItemToTrack);
  return {
    artistName: tracks[0]?.artist || artistName,
    coverUrl: tracks[0]?.coverUrl,
    genres: Array.from(new Set(tracks.map((t) => t.genre))).slice(0, 4),
    albums: Array.from(new Set(tracks.map((t) => t.album))).slice(0, 8),
    tracks,
  };
}

export async function fetchLyricsWithFallback(
  artist: string,
  title: string
): Promise<{ plainLyrics: string | null; syncedLyrics: string | null }> {
  const backend = await fetchJsonSafe<{
    plainLyrics?: string | null;
    syncedLyrics?: string | null;
    error?: string;
  }>(
    apiUrl(
      `/api/lyrics?artist=${encodeURIComponent(
        artist
      )}&title=${encodeURIComponent(title)}`
    )
  );
  if (backend.ok && backend.data) {
    return {
      plainLyrics: backend.data.plainLyrics ?? null,
      syncedLyrics: backend.data.syncedLyrics ?? null,
    };
  }
  if (!backend.isStaticMissing && backend.data?.error) {
    throw new Error(backend.data.error);
  }

  const res = await fetch(
    `https://lrclib.net/api/get?artist_name=${encodeURIComponent(
      artist
    )}&track_name=${encodeURIComponent(title)}`
  );
  if (res.status === 404) {
    return { plainLyrics: null, syncedLyrics: null };
  }
  if (!res.ok) {
    throw new Error("Şarkı sözleri alınırken bir sorun oluştu.");
  }
  const data = (await res.json()) as {
    plainLyrics?: string | null;
    syncedLyrics?: string | null;
  };
  return {
    plainLyrics: data.plainLyrics ?? null,
    syncedLyrics: data.syncedLyrics ?? null,
  };
}

export function generateLocalMoodPlaylist(
  moodPrompt: string,
  tracks: Track[]
): MoodPlaylistSuggestion {
  const q = moodPrompt.toLowerCase();

  let targetMood: TrackMood = "Odaklanma";
  if (
    q.includes("gece") ||
    q.includes("araba") ||
    q.includes("sürüş") ||
    q.includes("otoyol") ||
    q.includes("synth")
  ) {
    targetMood = "Gece Sürüşü";
  } else if (
    q.includes("yağmur") ||
    q.includes("hüzün") ||
    q.includes("melankol") ||
    q.includes("özlem") ||
    q.includes("sonbahar") ||
    q.includes("ayrılık")
  ) {
    targetMood = "Melankolik";
  } else if (
    q.includes("enerji") ||
    q.includes("spor") ||
    q.includes("koş") ||
    q.includes("dans") ||
    q.includes("mutlu") ||
    q.includes("yüksek")
  ) {
    targetMood = "Enerjik";
  } else if (
    q.includes("sakin") ||
    q.includes("dinlen") ||
    q.includes("akustik") ||
    q.includes("huzur") ||
    q.includes("uyku")
  ) {
    targetMood = "Sakin";
  }

  const wantsTurkish =
    q.includes("türkçe") ||
    q.includes("anadolu") ||
    q.includes("rock") ||
    q.includes("duman") ||
    q.includes("teoman");

  const scored = tracks
    .map((t) => {
      let score = 0;
      if (t.mood === targetMood) score += 50;
      if (wantsTurkish && t.region === "TR") score += 20;
      const blob =
        `${t.title} ${t.artist} ${t.genre} ${t.technicalNotes}`.toLowerCase();
      for (const word of q.split(/\s+/)) {
        if (word.length >= 3 && blob.includes(word)) score += 15;
      }
      return { id: t.id, score };
    })
    .sort((a, b) => b.score - a.score);

  const selectedTrackIds = scored.slice(0, 6).map((s) => s.id);

  return {
    playlistTitle: `${targetMood} Seçkisi`,
    playlistDescription: `"${moodPrompt.trim().slice(0, 70)}" hissine göre katalogdan hazırlanan akış.`,
    moodAnalysis: `İfaden "${targetMood}" atmosferine yakın duruyor; tempo ve armonik dokusu birbirini tamamlayan parçalar seçildi.`,
    suggestedMoodTag: targetMood,
    selectedTrackIds,
  };
}
