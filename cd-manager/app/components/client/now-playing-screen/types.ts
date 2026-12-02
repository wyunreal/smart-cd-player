import type { DisplayMode, PlayerCommand } from "@/api/types";

export type NowPlayingAlbumView = {
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  totalTracks: number;
  /** Album cover used in the info panel. */
  coverArt: string;
  /** Artwork printed on the disc face. */
  discArt: string;
};

export type NowPlayingTrackView = {
  number: number;
  title: string;
  artist: string;
  /** Elapsed time reported by the player, or null when unknown. */
  elapsedSeconds: number | null;
  /** Track duration from the metadata, or null when unknown. */
  durationSeconds: number | null;
};

/** Minimal track entry used by the track list opened from the stacked view. */
export type NowPlayingTrackListItem = {
  number: number;
  title: string;
};

export type NowPlayingViewData = {
  /** True when the player currently has a disc loaded. */
  hasDisc: boolean;
  album: NowPlayingAlbumView;
  track: NowPlayingTrackView | null;
  tracks: NowPlayingTrackListItem[];
  mode: DisplayMode;
  volume: number;
  muted: boolean;
  /** Index in `tracks` whose play command is currently in flight. */
  pendingTrackIndex: number | null;
};

export type NowPlayingCapabilities = {
  canTogglePlay: boolean;
  canTogglePower: boolean;
  /** True while the master power command is being prepared and sent. */
  isPowering: boolean;
  /** IR command whose sequence is currently in flight, if any. */
  pendingCommand: PlayerCommand | null;
  /** True while any transport or track sequence is in flight. */
  isPlaybackPending: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  canSeek: boolean;
  canControlVolume: boolean;
  canMute: boolean;
};

export type NowPlayingActions = {
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  /** Resolves true when the play sequence finished, false if it was skipped. */
  onSelectTrack: (index: number) => Promise<boolean>;
  onTogglePower: () => void;
};

/**
 * Everything the view needs. It is intentionally free of any data source; the
 * connected container maps the repository, display and audio state onto it.
 */
export type NowPlayingViewProps = {
  data: NowPlayingViewData;
  actions: NowPlayingActions;
  capabilities: NowPlayingCapabilities;
};
