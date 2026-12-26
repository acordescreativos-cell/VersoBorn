export const COMIC_GENRES = [
  'Fantasía',
  'Ciencia ficción',
  'Acción',
  'Fantasía oscura',
  'Romance',
  'Misterio',
  'Suspense / Thriller',
  'Aventura',
  'Drama',
  'Horror',
  'Paranormal',
  'Novela juvenil',
  'Ficción histórica',
  'Distopía',
  'Realismo mágico',
  'Comedia',
  'Slice of Life',
  'Poesía',
  'Fanfiction',
  'No ficción',
  'Otro',
] as const;

export type ComicGenre = (typeof COMIC_GENRES)[number];

export type WorkFormat = 'text' | 'comicart';

export type TextAlignment = 'left' | 'center' | 'right';

export type ComicStatus = 'draft' | 'published';

export type AppView =
  | 'home'
  | 'catalog'
  | 'reader-profile'
  | 'publish-promo'
  | 'register'
  | 'studio'
  | 'reader'
  | 'admin';

export type ModerationSeverity = 'warning' | 'urgent' | 'blocked';

export const MODERATION_REASON_CATEGORIES = [
  'Contenido ilegal',
  'Violencia extrema',
  'Contenido +18 sin etiquetar',
  'Derechos de autor',
  'Acoso / odio',
  'Otro',
] as const;

export type ModerationReasonCategory = (typeof MODERATION_REASON_CATEGORIES)[number];

export interface ModerationNotice {
  noticeId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  comicId: string;
  comicTitle: string;
  severity: ModerationSeverity;
  reasonCategory: ModerationReasonCategory;
  message: string;
  readByAuthor: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuthorProfile {
  authorId: string;
  displayName: string;
  handle: string;
  bio: string;
  country?: string;
  socialUrl?: string;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReaderProfile {
  readerId: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteComic {
  comicId: string;
  readerId: string;
  title: string;
  authorName: string;
  genre: ComicGenre;
  coverUrl: string;
  addedAt?: unknown;
}

export interface FollowedAuthor {
  authorId: string;
  readerId: string;
  displayName: string;
  handle: string;
  photoUrl: string;
  followedAt?: unknown;
  lastSeenAt?: unknown;
}

export type AuthorUpdateType = 'new_work' | 'new_chapter';

export interface AuthorUpdate {
  updateId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  comicId: string;
  comicTitle: string;
  type: AuthorUpdateType;
  chapterNumber: number;
  chapterTitle: string;
  coverUrl: string;
  createdAt?: unknown;
}

export interface ComicWork {
  comicId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  title: string;
  synopsis: string;
  genre: ComicGenre;
  format?: WorkFormat;
  status: ComicStatus;
  language: string;
  coverUrl: string;
  episodeCount: number;
  isMature?: boolean;
  isFeatured?: boolean;
  isBlocked?: boolean;
  blockedReason?: string;
  tags?: string[];
  readsCount?: number;
  uniqueReadersCount?: number;
  engagedReadersCount?: number;
  favoritesCount?: number;
  recentReadsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComicEpisode {
  episodeId: string;
  comicId: string;
  authorId: string;
  number: number;
  title: string;
  notes: string;
  body?: string;
  alignment?: TextAlignment;
  panelCount?: number;
  readsCount?: number;
  pageUrls: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReaderComicStat {
  comicId: string;
  readerId: string;
  lastUniqueDayKey: string;
  engagedSeconds: number;
  engagedAt?: unknown;
  lastReadAt?: unknown;
  updatedAt?: unknown;
}

export interface ComicPanel {
  panelId: string;
  episodeId: string;
  comicId: string;
  authorId: string;
  order: number;
  imageUrl: string;
  caption: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DraftPanelItem {
  localId: string;
  imageUrl: string;
  caption: string;
  originalWidth?: number;
  originalHeight?: number;
  isNearNineBySixteen?: boolean;
}

export interface ShowcaseSlide {
  id: string;
  title: string;
  author: string;
  genre: string;
  tagline: string;
  coverUrl: string;
  accentColor: string;
  indexLabel: string;
  galleryCovers?: { src: string; title: string }[];
  signature?: string;
}

export interface PublishPromoSlide {
  id: string;
  kicker: string;
  headline: string;
  subcopy: string;
  backdropUrl: string;
  indexLabel: string;
}

// Shared validation bounds synced with firebase-blueprint.json and firestore.rules
export const LIMITS = {
  idMin: 1,
  idMax: 128,
  displayNameMin: 2,
  displayNameMax: 80,
  handleMin: 3,
  handleMax: 40,
  bioMax: 400,
  readerBioMax: 300,
  countryMax: 80,
  socialUrlMax: 240,
  avatarMax: 60000,
  titleMin: 2,
  titleMax: 100,
  synopsisMin: 10,
  synopsisMax: 1200,
  coverUrlMax: 200000,
  panelImageMax: 200000,
  panelCaptionMax: 200,
  maxPanelsPerEpisode: 100,
  episodeBodyMax: 12000,
  episodePageUrlMax: 500,
  languageMin: 2,
  languageMax: 10,
  episodeNotesMax: 1500,
  episodePagesMax: 10,
  episodeNumberMin: 1,
  episodeNumberMax: 500,
  maxTagsPerWork: 15,
  tagMin: 2,
  tagMax: 30,
  engagedThresholdSeconds: 300,
  blockedReasonMax: 500,
  noticeMessageMin: 10,
  noticeMessageMax: 1500,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HTTPS_URL_PATTERN = /^https:\/\/.+/;
export const DATA_IMAGE_PATTERN = /^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/;
