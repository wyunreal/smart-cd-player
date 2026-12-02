import type { DisplayState, PlayerDefinition } from "@/api/types";
import { getPlayerStreamId } from "./display";

export type PlayerPowerIssue = {
  player: number | null;
  message: string;
};

export type PlayerPowerPlan =
  | {
      action: "toggle";
      /** Remote indexes that must receive the PowerSwitch command. */
      players: number[];
      turningOff: boolean;
    }
  | {
      action: "blocked";
      issues: PlayerPowerIssue[];
    };

const describeUnusableReading = (
  player: number,
  streamId: string,
  state: DisplayState | undefined,
): string => {
  if (!state) {
    return `Player ${player} (stream "${streamId}") has no reading in /display.`;
  }

  switch (state.status) {
    case "error":
      return `Player ${player} (stream "${streamId}"): ${
        state.error ?? "Could not read the player display."
      }`;
    case "starting":
      return `Player ${player} (stream "${streamId}") is still starting; its power state is not known yet.`;
    case "stale":
      return `Player ${player} (stream "${streamId}") has a stale display reading; its power state cannot be confirmed.`;
    default:
      return `Player ${player} (stream "${streamId}") has an unusable display reading.`;
  }
};

/**
 * Decide which players need a PowerSwitch toggle.
 *
 * The remote only exposes a toggle, so the command must be sent only to the
 * players whose state needs to change:
 * - every player is on -> toggle every player (turn them all off)
 * - at least one player is off -> toggle only the players that are off
 *
 * Any active player without a trustworthy /display reading blocks the whole
 * action. Acting on a partially known chain could leave the audio path broken.
 */
export const buildPlayerPowerPlan = (
  definitions: PlayerDefinition[],
  streams: Record<string, DisplayState>,
): PlayerPowerPlan => {
  const activePlayers = definitions.filter((definition) => definition.active);

  if (activePlayers.length === 0) {
    return {
      action: "blocked",
      issues: [{ player: null, message: "No active players are configured." }],
    };
  }

  const issues: PlayerPowerIssue[] = [];
  const powerStates: { player: number; on: boolean }[] = [];

  for (const definition of activePlayers) {
    const player = definition.remoteIndex;
    const streamId = getPlayerStreamId(definition);

    if (!streamId) {
      issues.push({
        player,
        message: `Player ${player} has no stream ID configured, so its power state cannot be read.`,
      });
      continue;
    }

    const state = streams[streamId];
    if (!state || state.status !== "ok") {
      issues.push({
        player,
        message: describeUnusableReading(player, streamId, state),
      });
      continue;
    }

    powerStates.push({ player, on: state.mode !== "off" });
  }

  if (issues.length > 0) {
    return { action: "blocked", issues };
  }

  const allOn = powerStates.every((state) => state.on);
  const players = allOn
    ? powerStates.map((state) => state.player)
    : powerStates
        .filter((state) => !state.on)
        .map((state) => state.player);

  return { action: "toggle", players, turningOff: allOn };
};
