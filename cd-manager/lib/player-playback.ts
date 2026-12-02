import type { DisplayState, PlayerDefinition } from "@/api/types";

const isInPlayback = (state: DisplayState | null | undefined): boolean =>
  state?.mode === "playing" || state?.mode === "paused";

/**
 * Players that must receive a Stop before a playback command is sent to
 * `targetPlayer`, so only one player remains playing or paused.
 *
 * Besides players whose latest display reading is playing/paused, include the
 * player that received the previous playback command. Display readings poll
 * once per second, so a quick switch could otherwise leave the previous player
 * running until its next reading arrives.
 */
export const getPlayersToStop = (
  definitions: PlayerDefinition[],
  displayStates: Record<number, DisplayState | null>,
  targetPlayer: number,
  previousPlayer: number | null = null,
): number[] => {
  const players = new Set<number>();

  for (const definition of definitions) {
    if (!definition.active || definition.remoteIndex === targetPlayer) {
      continue;
    }
    if (isInPlayback(displayStates[definition.remoteIndex])) {
      players.add(definition.remoteIndex);
    }
  }

  if (previousPlayer !== null && previousPlayer !== targetPlayer) {
    const previousIsActive = definitions.some(
      (definition) =>
        definition.active && definition.remoteIndex === previousPlayer,
    );
    if (previousIsActive) {
      players.add(previousPlayer);
    }
  }

  return [...players].sort((a, b) => a - b);
};
