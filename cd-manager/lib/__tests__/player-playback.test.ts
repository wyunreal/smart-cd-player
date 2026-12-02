import type { DisplayState, PlayerDefinition } from "@/api/types";
import { getPlayersToStop } from "../player-playback";

const reading = (mode: DisplayState["mode"]): DisplayState => ({
  status: "ok",
  mode,
  disc: null,
  track: null,
  minutes: null,
  seconds: null,
  timestamp: 1,
});

const player = (remoteIndex: number, active = true): PlayerDefinition => ({
  active,
  remoteIndex,
  capacity: 3,
});

describe("getPlayersToStop", () => {
  it("returns every other active player that is playing or paused", () => {
    expect(
      getPlayersToStop(
        [player(1), player(2), player(3)],
        {
          1: reading("playing"),
          2: reading("paused"),
          3: reading("stopped"),
        },
        3,
      ),
    ).toEqual([1, 2]);
  });

  it("never stops the target player", () => {
    expect(
      getPlayersToStop(
        [player(1), player(2)],
        { 1: reading("paused"), 2: reading("playing") },
        1,
      ),
    ).toEqual([2]);
  });

  it("ignores inactive players", () => {
    expect(
      getPlayersToStop(
        [player(1), player(2, false), player(3)],
        {
          1: reading("playing"),
          2: reading("playing"),
          3: reading("stopped"),
        },
        3,
      ),
    ).toEqual([1]);
  });

  it("includes the previous playback player even when its reading is stale", () => {
    expect(
      getPlayersToStop(
        [player(1), player(2), player(3)],
        {
          1: reading("stopped"),
          2: reading("stopped"),
          3: reading("playing"),
        },
        3,
        1,
      ),
    ).toEqual([1]);
  });

  it("does not duplicate a player already found in the display readings", () => {
    expect(
      getPlayersToStop(
        [player(1), player(2)],
        { 1: reading("playing"), 2: reading("paused") },
        2,
        1,
      ),
    ).toEqual([1]);
  });

  it("ignores a previous player that is no longer active", () => {
    expect(
      getPlayersToStop(
        [player(1, false), player(2), player(3)],
        { 1: reading("playing"), 2: reading("stopped"), 3: reading("playing") },
        3,
        1,
      ),
    ).toEqual([]);
  });
});
