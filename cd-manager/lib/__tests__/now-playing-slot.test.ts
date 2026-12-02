import type { DisplayState } from "@/api/types";
import { findNowPlayingSlot } from "../now-playing-slot";
import type { VirtualSlot } from "../virtual-slots";

const slot = (playerRemoteIndex: number, physicalSlot: number): VirtualSlot => ({
  index: 0,
  number: playerRemoteIndex * 10 + physicalSlot,
  playerRemoteIndex,
  playerIndex: playerRemoteIndex - 1,
  slot: physicalSlot,
  cd: null,
  isFirstOfPlayer: false,
});

const reading = (
  mode: DisplayState["mode"],
  disc: number | null = 1,
): DisplayState => ({
  status: "ok",
  mode,
  disc,
  track: null,
  minutes: null,
  seconds: null,
  timestamp: 1,
});

describe("findNowPlayingSlot", () => {
  const slots = [slot(1, 1), slot(2, 3), slot(2, 4)];

  it("finds the slot matching the playing player and disc", () => {
    expect(findNowPlayingSlot(slots, 2, reading("playing", 4))).toBe(slots[2]);
  });

  it("also matches a paused player", () => {
    expect(findNowPlayingSlot(slots, 1, reading("paused", 1))).toBe(slots[0]);
  });

  it("ignores players that are not playing or paused", () => {
    expect(findNowPlayingSlot(slots, 1, reading("stopped", 1))).toBeNull();
    expect(findNowPlayingSlot(slots, 1, reading("off", 1))).toBeNull();
  });

  it("returns null when the player or disc does not match", () => {
    expect(findNowPlayingSlot(slots, 3, reading("playing", 1))).toBeNull();
    expect(findNowPlayingSlot(slots, 2, reading("playing", 1))).toBeNull();
  });

  it("returns null when there is no display state or disc", () => {
    expect(findNowPlayingSlot(slots, 1, null)).toBeNull();
    expect(findNowPlayingSlot(slots, null, reading("playing", 1))).toBeNull();
    expect(findNowPlayingSlot(slots, 1, reading("playing", null))).toBeNull();
  });
});
