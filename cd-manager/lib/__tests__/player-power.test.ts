import type { DisplayState, PlayerDefinition } from "@/api/types";
import { buildPlayerPowerPlan } from "../player-power";

const reading = (
  mode: DisplayState["mode"],
  overrides: Partial<DisplayState> = {},
): DisplayState => ({
  status: "ok",
  mode,
  disc: null,
  track: null,
  minutes: null,
  seconds: null,
  timestamp: 1,
  ...overrides,
});

const player = (
  remoteIndex: number,
  streamId?: string,
  active = true,
): PlayerDefinition => ({
  active,
  remoteIndex,
  capacity: 3,
  streamId,
});

describe("buildPlayerPowerPlan", () => {
  it("turns every player off when all of them are on", () => {
    const definitions = [
      player(1, "stream-1"),
      player(2, "stream-2"),
      player(3, "stream-3"),
    ];

    expect(
      buildPlayerPowerPlan(definitions, {
        "stream-1": reading("playing"),
        "stream-2": reading("stopped"),
        "stream-3": reading("paused"),
      }),
    ).toEqual({
      action: "toggle",
      players: [1, 2, 3],
      turningOff: true,
    });
  });

  it("turns on only the players that are off in a mixed chain", () => {
    const definitions = [
      player(1, "stream-1"),
      player(2, "stream-2"),
      player(3, "stream-3"),
    ];

    expect(
      buildPlayerPowerPlan(definitions, {
        "stream-1": reading("stopped"),
        "stream-2": reading("off"),
        "stream-3": reading("playing"),
      }),
    ).toEqual({
      action: "toggle",
      players: [2],
      turningOff: false,
    });
  });

  it("turns every player on when all of them are off", () => {
    const definitions = [player(1, "stream-1"), player(2, "stream-2")];

    expect(
      buildPlayerPowerPlan(definitions, {
        "stream-1": reading("off"),
        "stream-2": reading("off"),
      }),
    ).toEqual({
      action: "toggle",
      players: [1, 2],
      turningOff: false,
    });
  });

  it("ignores inactive players", () => {
    const definitions = [
      player(1, "stream-1"),
      player(2, "stream-2", false),
      player(3, "stream-3"),
    ];

    expect(
      buildPlayerPowerPlan(definitions, {
        "stream-1": reading("playing"),
        "stream-2": reading("off"),
        "stream-3": reading("playing"),
      }),
    ).toEqual({
      action: "toggle",
      players: [1, 3],
      turningOff: true,
    });
  });

  it("blocks the action when an active player reports a display error", () => {
    const definitions = [player(1, "stream-1"), player(2, "stream-2")];

    const plan = buildPlayerPowerPlan(definitions, {
      "stream-1": reading("playing"),
      "stream-2": reading("off", {
        status: "error",
        error: "could not capture a frame",
      }),
    });

    expect(plan.action).toBe("blocked");
    if (plan.action !== "blocked") return;
    expect(plan.issues).toEqual([
      {
        player: 2,
        message:
          'Player 2 (stream "stream-2"): could not capture a frame',
      },
    ]);
  });

  it("blocks the action when a player has no reading in /display", () => {
    const definitions = [player(1, "stream-1"), player(2, "stream-2")];

    const plan = buildPlayerPowerPlan(definitions, {
      "stream-1": reading("playing"),
    });

    expect(plan.action).toBe("blocked");
    if (plan.action !== "blocked") return;
    expect(plan.issues).toEqual([
      {
        player: 2,
        message:
          'Player 2 (stream "stream-2") has no reading in /display.',
      },
    ]);
  });

  it("blocks the action when a player has no stream id", () => {
    const definitions = [player(1, "stream-1"), player(2)];

    const plan = buildPlayerPowerPlan(definitions, {
      "stream-1": reading("playing"),
    });

    expect(plan.action).toBe("blocked");
    if (plan.action !== "blocked") return;
    expect(plan.issues[0].player).toBe(2);
    expect(plan.issues[0].message).toContain("no stream ID");
  });

  it.each(["starting", "stale"] as const)(
    "blocks the action on %s readings",
    (status) => {
      const definitions = [player(1, "stream-1")];

      const plan = buildPlayerPowerPlan(definitions, {
        "stream-1": reading("off", { status }),
      });

      expect(plan.action).toBe("blocked");
      if (plan.action !== "blocked") return;
      expect(plan.issues[0].player).toBe(1);
      expect(plan.issues[0].message.toLowerCase()).toContain(status);
    },
  );

  it("blocks the action when there are no active players", () => {
    expect(
      buildPlayerPowerPlan([player(1, "stream-1", false)], {
        "stream-1": reading("playing"),
      }),
    ).toEqual({
      action: "blocked",
      issues: [{ player: null, message: "No active players are configured." }],
    });
  });
});
