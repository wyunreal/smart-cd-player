/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
"use client";

import { VirtualSlot } from "@/lib/virtual-slots";
import {
  alpha,
  Box,
  CircularProgress,
  IconButton,
  Typography,
  useTheme,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import Carousel from "./carousel";
import { PlayArrowRounded } from "@mui/icons-material";
import useMediaQuery from "@mui/material/useMediaQuery";

const useViewportHeight = () => {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return height;
};

const PlayerSlots = ({
  items,
  containerWidth,
  selectedIndex,
  isPlayDiskButtonVisible,
  isPlaybackPending,
  pendingAlbumSlotNumber,
  handleSelectedSlotChange,
  handleAlbumPlay,
}: {
  items: VirtualSlot[];
  containerWidth: number;
  selectedIndex: number;
  isPlayDiskButtonVisible: boolean;
  isPlaybackPending: boolean;
  pendingAlbumSlotNumber: number | null;
  handleSelectedSlotChange: (index: number) => void;
  handleAlbumPlay: () => void;
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const viewportHeight = useViewportHeight();

  const widthBasedDimension =
    containerWidth < 420
      ? 140
      : containerWidth < 630
        ? 220
        : containerWidth < 820
          ? 280
          : containerWidth < 1200
            ? 340
            : containerWidth < 1600
              ? 420
              : containerWidth < 2000
                ? 520
                : 620;

  // Keep room for the spectrum title and the slot details panel below.
  const heightCap =
    viewportHeight > 0
      ? Math.round(viewportHeight * 0.55)
      : Number.POSITIVE_INFINITY;
  const slotsDimensionPx = Math.max(
    140,
    Math.min(widthBasedDimension, heightCap),
  );
  const slotsDimension = `${slotsDimensionPx}px`;

  return (
    <Carousel<VirtualSlot>
      items={items}
      containerWidth={containerWidth}
      slideDimensions={{
        width: slotsDimension,
        height: slotsDimension,
      }}
      renderItem={(item, i, containerWidth, itemDimensions, selected) => {
        const isSelected = selected === item.index;
        const isPlayPending = pendingAlbumSlotNumber === item.number;

        return (
          <Box
            key={item.number}
            sx={{
              position: "relative",
              minWidth: `${containerWidth}px`,
              height: `${slotsDimension}`,
              alignItems: "center",
              marginLeft: i > 0 ? `-${containerWidth / 4}px` : 0,
              marginRight: `-${containerWidth / 4}px`,
              display: "flex",
              justifyContent: "center",
              scrollSnapAlign: "start",
            }}
          >
            {item.isFirstOfPlayer && (
              <Typography
                variant="overline"
                sx={{
                  position: "absolute",
                  top: 4,
                  left: "50%",
                  transform: "translateX(-50%)",
                  whiteSpace: "nowrap",
                  pointerEvents: "none",
                  color: "text.secondary",
                  zIndex: 101,
                }}
              >
                {`Player ${item.playerRemoteIndex}`}
              </Typography>
            )}
            {item.cd ? (
              <div style={{ position: "relative" }}>
                <img
                  style={{
                    display: "block",
                    borderRadius: "16px",
                    zIndex: isSelected ? 100 : 0,
                  }}
                  src={item.cd.art?.album?.uri || "/cd-placeholder-big.png"}
                  width={itemDimensions.width}
                  height={itemDimensions.height}
                />
                {isSelected && isPlayDiskButtonVisible && (
                  <IconButton
                    onClick={() => handleAlbumPlay()}
                    disabled={isPlaybackPending}
                    aria-label={
                      isPlayPending ? "Starting playback" : "Play album"
                    }
                    sx={{
                      position: "absolute",
                      right: isMobile ? "50%" : "24px",
                      bottom: isMobile ? "50%" : "24px",
                      transform: isMobile ? "translate(50%, 50%)" : "none",
                      zIndex: 100,
                      backgroundColor: alpha(
                        theme.palette.background.paper,
                        0.4,
                      ),
                      "&:hover": {
                        backgroundColor: alpha(
                          theme.palette.background.paper,
                          0.8,
                        ),
                      },
                    }}
                  >
                    {isPlayPending ? (
                      <CircularProgress size={35} />
                    ) : (
                      <PlayArrowRounded fontSize="large" />
                    )}
                  </IconButton>
                )}
              </div>
            ) : (
              <svg
                width={`calc(${itemDimensions.width}/1.5`}
                height={`calc(${itemDimensions.height}/1.5`}
                viewBox="-2.5 -2.5 25 25"
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                fill={alpha(theme.palette.text.primary, 0.05)}
                strokeWidth={0.2}
                stroke={alpha(theme.palette.text.primary, 0.3)}
              >
                <g id="layer1">
                  <path d="M 10 0 A 10 10 0 0 0 0 10 A 10 10 0 0 0 10 20 A 10 10 0 0 0 20 10 A 10 10 0 0 0 10 0 z M 10 1 A 9 9 0 0 1 19 10 A 9 9 0 0 1 10 19 A 9 9 0 0 1 1 10 A 9 9 0 0 1 10 1 z M 10 6 A 4 4 0 0 0 6 10 A 4 4 0 0 0 10 14 A 4 4 0 0 0 14 10 A 4 4 0 0 0 10 6 z M 10 7 A 3 3 0 0 1 13 10 A 3 3 0 0 1 10 13 A 3 3 0 0 1 7 10 A 3 3 0 0 1 10 7 z M 10 8 A 2 2 0 0 0 8 10 A 2 2 0 0 0 10 12 A 2 2 0 0 0 12 10 A 2 2 0 0 0 10 8 z M 10 9 A 1 1 0 0 1 11 10 A 1 1 0 0 1 10 11 A 1 1 0 0 1 9 10 A 1 1 0 0 1 10 9 z" />
                </g>
              </svg>
            )}
          </Box>
        );
      }}
      selectedIndex={selectedIndex}
      onSelectedIndexChange={handleSelectedSlotChange}
    />
  );
};

export default PlayerSlots;
