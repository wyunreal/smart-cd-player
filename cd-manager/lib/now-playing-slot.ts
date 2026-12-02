import type { DisplayState } from "@/api/types";
import type { VirtualSlot } from "./virtual-slots";

/**
 * Finds the visible slot that matches the player and disc currently playing or
 * paused. Returns null when there is no playback or the slot is not visible.
 */
export const findNowPlayingSlot = (
  visibleSlots: VirtualSlot[],
  player: number | null,
  displayState: DisplayState | null,
): VirtualSlot | null => {
  if (player === null || displayState === null) return null;

  const mode = displayState.mode;
  if (mode !== "playing" && mode !== "paused") return null;
  if (displayState.disc == null) return null;

  return (
    visibleSlots.find(
      (slot) =>
        slot.playerRemoteIndex === player && slot.slot === displayState.disc,
    ) ?? null
  );
};
