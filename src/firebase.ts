import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type { ListeningStats, Playlist, Track, TrackMood, UserProfile } from "./types";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

const ALLOWED_MOODS = new Set<TrackMood>([
  "Odaklanma",
  "Melankolik",
  "Gece Sürüşü",
  "Enerjik",
  "Sakin",
]);

function normalizeMood(val: unknown): TrackMood {
  return typeof val === "string" && ALLOWED_MOODS.has(val as TrackMood)
    ? (val as TrackMood)
    : "Odaklanma";
}

function buildUsernameHandle(firebaseUser: FirebaseUser): string {
  const base =
    firebaseUser.email?.split("@")[0] ||
    firebaseUser.displayName ||
    firebaseUser.uid.slice(0, 10);
  const cleaned = base.trim().replace(/\s+/g, "_").slice(0, 40);
  return cleaned.length >= 2 ? cleaned : `dinleyici_${firebaseUser.uid.slice(0, 6)}`;
}

function buildDisplayName(firebaseUser: FirebaseUser): string {
  const raw =
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split("@")[0]?.trim() ||
    "Müzik Sever";
  const clipped = raw.slice(0, 60);
  return clipped.length >= 2 ? clipped : "Müzik Sever";
}

function timestampToIso(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export interface LibraryStatePayload {
  playlists: Playlist[];
  likedIds: string[];
  customTracks: Track[];
  stats: ListeningStats;
}

export function sanitizeLibraryStateForFirestore(state: {
  playlists: unknown[];
  likedIds: string[];
  customTracks: unknown[];
  stats: unknown;
}) {
  const playlists = Array.isArray(state.playlists)
    ? stripUndefinedDeep(state.playlists).slice(0, 50)
    : [];
  const likedIds = Array.isArray(state.likedIds)
    ? state.likedIds
        .filter((id): id is string => typeof id === "string" && id.length > 0)
        .map((id) => id.slice(0, 128))
        .slice(0, 200)
    : [];
  const customTracks = Array.isArray(state.customTracks)
    ? stripUndefinedDeep(state.customTracks).slice(0, 50)
    : [];
  const stats =
    state.stats && typeof state.stats === "object" && !Array.isArray(state.stats)
      ? stripUndefinedDeep(state.stats as Record<string, unknown>)
      : {};

  return { playlists, likedIds, customTracks, stats };
}

export async function loadOrCreateGoogleProfile(
  firebaseUser: FirebaseUser,
  localFallbackState: {
    playlists: unknown[];
    likedIds: string[];
    customTracks: unknown[];
    stats: unknown;
  }
): Promise<{
  user: UserProfile;
  state: Partial<LibraryStatePayload> | null;
  isNewUser: boolean;
}> {
  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const statePath = `userStates/${uid}`;

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(doc(db, "users", uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let isNewUser = false;
  let userProfile: UserProfile;

  if (!existingUserSnap.exists()) {
    isNewUser = true;
    const username = buildUsernameHandle(firebaseUser);
    const displayName = buildDisplayName(firebaseUser);
    const photoURL = firebaseUser.photoURL?.slice(0, 500) || undefined;

    const createPayload: Record<string, unknown> = {
      uid,
      username,
      displayName,
      bio: "",
      favoriteMood: "Odaklanma",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      createPayload.photoURL = photoURL;
    }

    try {
      await setDoc(doc(db, "users", uid), createPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }

    userProfile = {
      id: uid,
      username,
      displayName,
      bio: "",
      favoriteMood: "Odaklanma",
      photoURL,
      authProvider: "google",
      createdAt: new Date().toISOString(),
    };
  } else {
    const d = existingUserSnap.data();
    userProfile = {
      id: uid,
      username: typeof d.username === "string" ? d.username : buildUsernameHandle(firebaseUser),
      displayName: typeof d.displayName === "string" ? d.displayName : buildDisplayName(firebaseUser),
      bio: typeof d.bio === "string" ? d.bio : "",
      favoriteMood: normalizeMood(d.favoriteMood),
      photoURL:
        typeof d.photoURL === "string"
          ? d.photoURL
          : firebaseUser.photoURL?.slice(0, 500),
      authProvider: "google",
      createdAt: timestampToIso(d.createdAt),
    };
  }

  let existingStateSnap;
  try {
    existingStateSnap = await getDoc(doc(db, "userStates", uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, statePath);
  }

  if (!existingStateSnap.exists()) {
    const clean = sanitizeLibraryStateForFirestore(localFallbackState);
    try {
      await setDoc(doc(db, "userStates", uid), {
        uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, statePath);
    }
    return { user: userProfile, state: null, isNewUser };
  }

  const sd = existingStateSnap.data();
  return {
    user: userProfile,
    state: {
      playlists: Array.isArray(sd.playlists) ? (sd.playlists as Playlist[]) : undefined,
      likedIds: Array.isArray(sd.likedIds) ? (sd.likedIds as string[]) : undefined,
      customTracks: Array.isArray(sd.customTracks) ? (sd.customTracks as Track[]) : undefined,
      stats: sd.stats && typeof sd.stats === "object" ? (sd.stats as ListeningStats) : undefined,
    },
    isNewUser,
  };
}

export async function updateFirestoreUserProfile(
  uid: string,
  updates: {
    displayName: string;
    bio: string;
    favoriteMood: TrackMood;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const cleanDisplayName = updates.displayName.trim().slice(0, 60);
  const cleanBio = updates.bio.trim().slice(0, 200);
  const cleanMood = normalizeMood(updates.favoriteMood);

  try {
    await updateDoc(doc(db, "users", uid), {
      displayName: cleanDisplayName.length >= 2 ? cleanDisplayName : "Müzik Sever",
      bio: cleanBio,
      favoriteMood: cleanMood,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncFirestoreLibraryState(
  uid: string,
  state: {
    playlists: unknown[];
    likedIds: string[];
    customTracks: unknown[];
    stats: unknown;
  }
): Promise<void> {
  const path = `userStates/${uid}`;
  const clean = sanitizeLibraryStateForFirestore(state);

  try {
    await updateDoc(doc(db, "userStates", uid), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Eğer doküman henüz yoksa oluşturmayı dene
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("No document to update") || msg.includes("not-found")) {
      try {
        await setDoc(doc(db, "userStates", uid), {
          uid,
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
