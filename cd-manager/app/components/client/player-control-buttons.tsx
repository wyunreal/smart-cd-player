"use client";

import { CircularProgress, IconButton, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useCallback, useContext, useState } from "react";
import { DataRepositoryContext } from "@/app/providers/data-repository";
import {
  PowerSettingsNewIcon,
  SearchOutlinedIcon,
  KeyboardArrowDownIcon,
} from "@/app/icons";
import ResponsiveDialog from "./dialog/responsive-dialog";
import SearchSlotForm from "@/app/forms/search-slot";
import NowPlaying from "./now-playing";
import TransportButtons from "./transport-buttons";
import usePlayerPower from "@/app/hooks/use-player-power";

const PlayerControlButtons = () => {
  const {
    focusedPlayer,
    visibleSlots,
    setSelectedVirtualNumber,
    nowPlayingPlayer,
    nowPlayingStreamId,
    nowPlayingDisplayState,
    displayState,
  } = useContext(DataRepositoryContext);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [searchOpen, setSearchOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const { canTogglePower, isPowering, togglePower, powerDialog } =
    usePlayerPower();

  const handleSlotSelect = useCallback(
    (virtualNumber: number) => {
      setSelectedVirtualNumber(virtualNumber);
      setSearchOpen(false);
    },
    [setSelectedVirtualNumber],
  );

  return (
    <>
      <IconButton
        onClick={() => setSearchOpen(true)}
        disabled={visibleSlots.length === 0}
      >
        <SearchOutlinedIcon />
      </IconButton>
      <TransportButtons
        player={focusedPlayer}
        displayState={displayState}
      />
      <IconButton
        onClick={() => {
          void togglePower();
        }}
        disabled={!canTogglePower}
        aria-label={isPowering ? "Changing player power" : "Toggle all players"}
      >
        {isPowering ? (
          <CircularProgress size={24} />
        ) : (
          <PowerSettingsNewIcon />
        )}
      </IconButton>
      {isMobile && (
        <IconButton onClick={() => setNowPlayingOpen(true)}>
          <KeyboardArrowDownIcon />
        </IconButton>
      )}
      <ResponsiveDialog
        title="Search"
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        noPadding
      >
        <SearchSlotForm
          slots={visibleSlots}
          onSlotSelect={handleSlotSelect}
          isOpen={searchOpen}
        />
      </ResponsiveDialog>
      <ResponsiveDialog
        title="Now Playing"
        isOpen={nowPlayingOpen}
        onClose={() => setNowPlayingOpen(false)}
        headless
        adaptToContentInMobile
      >
        <NowPlaying
          player={nowPlayingPlayer}
          streamId={nowPlayingStreamId}
          displayState={nowPlayingDisplayState}
        />
      </ResponsiveDialog>
      {powerDialog}
    </>
  );
};

export default PlayerControlButtons;
