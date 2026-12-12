export type MoodCategory =
  | "Tümü"
  | "Odaklanma"
  | "Melankolik"
  | "Gece Sürüşü"
  | "Enerjik"
  | "Sakin";

export type TrackMood = Exclude<MoodCategory, "Tümü">;

export type SeasonKey = "spring" | "summer" | "autumn" | "winter";

export type SynthProfile =
  | "analog_pad"
  | "lofi_rhodes"
  | "synthwave_arp"
  | "anatolian_pluck"
  | "midnight_jazz"
  | "ambient_drone";

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  mood: TrackMood;
  bpm: number;
  musicalKey: string;
  durationSec: number;
  coverUrl?: string;
  audioUrl?: string;
  youtubeIds?: string[];
  accentTone: string;
  synthProfile: SynthProfile;
  rootHz: number;
  technicalNotes: string;
  isCustom?: boolean;
  releaseDate?: string;
  region?: "TR" | "Global";
}

export interface ArtistProfileData {
  artistName: string;
  coverUrl?: string;
  genres: string[];
  albums: string[];
  tracks: Track[];
}

export interface ListeningStats {
  totalSeconds: number;
  trackSeconds: Record<string, number>;
  artistSeconds: Record<string, number>;
  moodSeconds: Record<string, number>;
  playedTrackIds: string[];
  lyricsOpenedCount: number;
  aiAskedCount: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  mood: TrackMood;
  trackIds: string[];
  createdAt: string;
  coverUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
  isError?: boolean;
}

export interface MoodPlaylistSuggestion {
  playlistTitle: string;
  playlistDescription: string;
  moodAnalysis: string;
  suggestedMoodTag: string;
  selectedTrackIds: string[];
  externalRecommendations?: Array<{
    title: string;
    artist: string;
    reason: string;
  }>;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  favoriteMood: TrackMood;
  photoURL?: string;
  authProvider?: "google" | "local";
  createdAt: string;
}

export type ActiveTab =
  | "discover"
  | "playlists"
  | "catalog"
  | "artist"
  | "profile"
  | "assistant";
