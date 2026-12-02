"use client";

import { Alert, Box, Typography } from "@mui/material";
import { useCallback, useContext, useRef, useState } from "react";
import { PlayerCommand } from "@/api/types";
import { sendPowerToPlayers } from "@/api/player-remote/client";
import {
  buildPlayerPowerPlan,
  type PlayerPowerIssue,
} from "@/lib/player-power";
import { DataRepositoryContext } from "@/app/providers/data-repository";
import ResponsiveDialog from "@/app/components/client/dialog/responsive-dialog";

type PowerDialogState = {
  title: string;
  intro: string;
  issues: PlayerPowerIssue[];
};

const usePlayerPower = () => {
  const { playerDefinitions, irRemoteClients, readDisplaySnapshot } =
    useContext(DataRepositoryContext);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [dialog, setDialog] = useState<PowerDialogState | null>(null);

  // `init()` loads commands by mutating each client's internal set, without
  // changing the array identity, so this must be evaluated on every render.
  const canTogglePower = irRemoteClients.some(
    (client) =>
      client?.isCommandSupported(PlayerCommand.PowerSwitch) ?? false,
  );

  const togglePower = useCallback(async () => {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);

    try {
      // Read /display again instead of trusting the polled, debounced state:
      // an error must block the action as soon as it happens.
      const streams = await readDisplaySnapshot();
      const plan = buildPlayerPowerPlan(playerDefinitions ?? [], streams);

      if (plan.action === "blocked") {
        setDialog({
          title: "Power unavailable",
          intro:
            "No power commands were sent. The state of every player must be readable from /display before changing power.",
          issues: plan.issues,
        });
        return;
      }

      // This is cache-first: it only reads the device when the one-hour
      // command cache is missing, expired or was cleared.
      await Promise.all(
        plan.players.map(async (player) => {
          const client = irRemoteClients[player - 1];
          if (!client) return;
          try {
            await client.init();
          } catch (error) {
            console.error(
              `Failed to load IR commands for player ${player}`,
              error,
            );
          }
        }),
      );

      const unavailable = plan.players.flatMap((player) => {
        const client = irRemoteClients[player - 1];
        if (client?.isCommandSupported(PlayerCommand.PowerSwitch)) {
          return [];
        }
        return [
          {
            player,
            message: `Player ${player} does not have an available IR remote for the power command.`,
          },
        ];
      });

      if (unavailable.length > 0) {
        setDialog({
          title: "Power unavailable",
          intro:
            "No power commands were sent because some players cannot be controlled.",
          issues: unavailable,
        });
        return;
      }

      const failed = await sendPowerToPlayers(irRemoteClients, plan.players);
      if (failed.length > 0) {
        setDialog({
          title: "Power command failed",
          intro:
            "Some players did not receive the power command. Their state may not have changed.",
          issues: failed.map((player) => ({
            player,
            message: `Player ${player} did not accept the power command.`,
          })),
        });
      }
    } catch (error) {
      console.error("Failed to read display state for power", error);
      setDialog({
        title: "Power unavailable",
        intro: "No power commands were sent because /display could not be read.",
        issues: [
          {
            player: null,
            message:
              "Check that composite-video-parser is running and that /display is reachable.",
          },
        ],
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [irRemoteClients, playerDefinitions, readDisplaySnapshot]);

  const powerDialog = (
    <ResponsiveDialog
      title={dialog?.title ?? "Power unavailable"}
      isOpen={dialog !== null}
      onClose={() => setDialog(null)}
    >
      {dialog && (
        <Alert severity="error" variant="outlined">
          <Typography
            variant="body2"
            sx={{ mb: dialog.issues.length > 0 ? 1 : 0 }}
          >
            {dialog.intro}
          </Typography>
          {dialog.issues.length > 0 && (
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {dialog.issues.map((issue, index) => (
                <li key={`${issue.player ?? "global"}-${index}`}>
                  <Typography variant="body2">{issue.message}</Typography>
                </li>
              ))}
            </Box>
          )}
        </Alert>
      )}
    </ResponsiveDialog>
  );

  return {
    canTogglePower: canTogglePower && !busy,
    isPowering: busy,
    togglePower,
    powerDialog,
  };
};

export default usePlayerPower;
