"use client";

import { Box, CircularProgress, IconButton } from "@mui/material";
import { useCallback, useContext, useMemo } from "react";
import { DataRepositoryContext, type PlayerSlot } from "@/app/providers/data-repository";
import { DisplayState, PlayerCommand } from "@/api/types";
import {
  SkipPreviousIcon,
  PlayArrowIcon,
  PauseIcon,
  SkipNextIcon,
  VolumeUpIcon,
  VolumeOffIcon,
} from "@/app/icons";
import useAudioStream from "@/app/hooks/use-audio-stream";
import usePendingAction from "@/app/hooks/use-pending-action";
import EqualizerButton from "@/app/components/client/equalizer-button";

const commandKey = (command: PlayerCommand) => `command:${command}`;

type TransportButtonsProps = {
  /** Player the buttons control. Defaults to the command player. */
  player?: number | null;
  /** Display reading used for the play/pause state. Defaults to the command player's. */
  displayState?: DisplayState | null;
};

const TransportButtons = ({
  player,
  displayState: displayStateProp,
}: TransportButtonsProps) => {
  const {
    irRemoteClients,
    playerContent,
    commandPlayer,
    commandDisplayState,
    sendPlaybackSequence,
  } = useContext(DataRepositoryContext);
  const playerIndex = player !== undefined ? player : commandPlayer;
  const displayState =
    displayStateProp !== undefined ? displayStateProp : commandDisplayState;
  const { muted, toggleMute, ready: audioReady } = useAudioStream();
  const { pendingKey, run } = usePendingAction();
  const isBusy = pendingKey !== null;

  const isPlaying = displayState?.mode === "playing";
  const isOff = displayState?.mode === "off";

  const totalTracks = useMemo(() => {
    if (playerIndex === null || displayState?.disc == null) return null;
    const slots = playerContent[playerIndex - 1];
    const slot = slots?.find((s: PlayerSlot) => s.slot === displayState.disc);
    return slot?.cd?.tracks?.length ?? null;
  }, [playerIndex, playerContent, displayState?.disc]);

  const currentTrack = displayState?.track ?? null;
  const isFirstTrack = currentTrack != null && currentTrack <= 1;
  const isLastTrack =
    currentTrack != null && totalTracks != null && currentTrack >= totalTracks;

  const currentRemoteClient =
    playerIndex !== null ? irRemoteClients[playerIndex - 1] : null;

  const sendCommand = useCallback(
    (command: PlayerCommand) => {
      if (!currentRemoteClient || playerIndex === null) return;
      void run(commandKey(command), async () => {
        try {
          await sendPlaybackSequence(playerIndex, [
            { command, delayAfterMs: 0 },
          ]);
        } catch (e) {
          console.error("Failed to send command", e);
        }
      });
    },
    [currentRemoteClient, playerIndex, run, sendPlaybackSequence],
  );

  const isCommandSupported = useCallback(
    (command: PlayerCommand) => {
      return currentRemoteClient?.isCommandSupported(command) ?? false;
    },
    [currentRemoteClient],
  );

  return (
    <Box sx={{ display: "flex", justifyContent: "center", gap: 0.5 }}>
      <IconButton
        onClick={() => sendCommand(PlayerCommand.PreviousTrack)}
        disabled={
          isBusy ||
          isOff ||
          !isCommandSupported(PlayerCommand.PreviousTrack) ||
          isFirstTrack
        }
      >
        {pendingKey === commandKey(PlayerCommand.PreviousTrack) ? (
          <CircularProgress size={24} />
        ) : (
          <SkipPreviousIcon />
        )}
      </IconButton>
      {isPlaying ? (
        <IconButton
          onClick={() => sendCommand(PlayerCommand.Pause)}
          disabled={isBusy || isOff || !isCommandSupported(PlayerCommand.Pause)}
        >
          {pendingKey === commandKey(PlayerCommand.Pause) ? (
            <CircularProgress size={24} />
          ) : (
            <PauseIcon />
          )}
        </IconButton>
      ) : (
        <IconButton
          onClick={() => sendCommand(PlayerCommand.Play)}
          disabled={isBusy || isOff || !isCommandSupported(PlayerCommand.Play)}
        >
          {pendingKey === commandKey(PlayerCommand.Play) ? (
            <CircularProgress size={24} />
          ) : (
            <PlayArrowIcon />
          )}
        </IconButton>
      )}
      <IconButton
        onClick={() => sendCommand(PlayerCommand.NextTrack)}
        disabled={
          isBusy ||
          isOff ||
          !isCommandSupported(PlayerCommand.NextTrack) ||
          isLastTrack
        }
      >
        {pendingKey === commandKey(PlayerCommand.NextTrack) ? (
          <CircularProgress size={24} />
        ) : (
          <SkipNextIcon />
        )}
      </IconButton>
      <IconButton
        onClick={toggleMute}
        disabled={!audioReady}
      >
        {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
      </IconButton>
      <EqualizerButton />
    </Box>
  );
};

export default TransportButtons;
