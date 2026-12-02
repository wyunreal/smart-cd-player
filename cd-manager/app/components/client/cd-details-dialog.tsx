/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
import {
  alpha,
  Box,
  CircularProgress,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";

import ResponsiveDialog from "./dialog/responsive-dialog";
import { DataRepositoryContext } from "@/app/providers/data-repository";
import { useContext } from "react";
import { PlayCircleOutlineOutlinedIcon } from "@/app/icons";
import Album from "./album";
import PlayingIndicator from "./playing-indicator";

type CdDetailsDialogProps = {
  cdId: number | null;
  onDialogClosed: () => void;
  onTrackPlayClick?: (trackIndex: number) => void;
  isTrackPlaySupported?: (trackNumber: number) => boolean;
  isPlaybackPending?: boolean;
  pendingTrackNumber?: number | null;
  playingTrackNumber?: number | null;
};

const CdDetailsDialog = ({
  cdId,
  onDialogClosed,
  onTrackPlayClick,
  isTrackPlaySupported = () => true,
  isPlaybackPending = false,
  pendingTrackNumber = null,
  playingTrackNumber = null,
}: CdDetailsDialogProps) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const { getCdById } = useContext(DataRepositoryContext);
  const cd = cdId !== null ? getCdById(cdId) : null;

  return (
    <>
      <ResponsiveDialog
        isOpen={cdId !== null}
        onClose={onDialogClosed}
        title={
          (cd?.diskAmount || 1) > 1
            ? `${cd?.title}, Disc ${cd?.diskNumber}`
            : cd?.title || "Album details"
        }
        forcedHeight={isMobile ? undefined : 500}
        noHeader
        noScroll
      >
        {cd && (
          <Box
            sx={{
              position: "relative",
              height: isMobile ? "calc(100dvh + 16px)" : "150vh",
            }}
          >
            <div
              style={{
                filter: "blur(16px)",
                marginTop: "-48px",
                marginLeft: "-48px",
                marginRight: "-48px",
              }}
            >
              <img
                src={cd.art?.album?.uri || "/cd-placeholder-big.png"}
                style={{
                  height: "230px",
                  width: "100%",
                }}
              />
            </div>

            <Box
              sx={{
                position: "absolute",
                inset: isMobile ? "-16px" : "-32px",
                background: `${alpha(theme.palette.background.default, 0.5)}`,
              }}
            >
              <Box paddingBottom={2} sx={{ marginTop: "254px" }}>
                <Box
                  sx={{
                    "&::-webkit-scrollbar": {
                      display: "none",
                      scrollbarWidth: "none",
                      overflowStyle: "none",
                    },
                    scrollbarWidth: "none",
                    overflowStyle: "none",
                    overflow: "auto",
                    maxHeight: isMobile ? "calc(100dvh - 223px)" : "309px",
                  }}
                >
                  <Box m={2}>
                    <List>
                      {cd.tracks.map((track, index) => {
                        const trackNumber = index + 1;
                        const isPending = pendingTrackNumber === trackNumber;
                        const isPlaying = playingTrackNumber === trackNumber;

                        return (
                          <div key={index}>
                            <ListItem
                              sx={{ paddingX: 0, alignItems: "flex-start" }}
                            >
                              {onTrackPlayClick && (
                                <IconButton
                                  color="primary"
                                  sx={{
                                    mr: isMobile ? 0 : 2,
                                  }}
                                  onClick={() => onTrackPlayClick(index)}
                                  disabled={
                                    !isTrackPlaySupported(trackNumber) ||
                                    isPlaybackPending
                                  }
                                  aria-label={
                                    isPending
                                      ? `Starting track ${trackNumber}`
                                      : isPlaying
                                        ? `Track ${trackNumber} is playing`
                                        : `Play track ${trackNumber}`
                                  }
                                >
                                  {isPending ? (
                                    <CircularProgress size={24} />
                                  ) : isPlaying ? (
                                    <PlayingIndicator size={24} />
                                  ) : (
                                    <PlayCircleOutlineOutlinedIcon />
                                  )}
                                </IconButton>
                              )}
                              <ListItemText sx={{ my: "8px" }}>
                                <Box
                                  sx={{ display: "flex", alignItems: "start" }}
                                >
                                  <Typography sx={{ minWidth: "32px" }}>
                                    {trackNumber}.
                                  </Typography>
                                  <Typography>{track.title}</Typography>
                                </Box>
                              </ListItemText>
                            </ListItem>
                            <Divider />
                          </div>
                        );
                      })}
                    </List>
                  </Box>
                </Box>
              </Box>
            </Box>
            <div style={{ position: "absolute", top: 64, left: 2 }}>
              <Box>
                <Album
                  imageUri={cd.art?.album?.uri || "/cd-placeholder-big.png"}
                  size={140}
                />
              </Box>
            </div>
            <div
              style={{
                position: "absolute",
                top: 64,
                left: isMobile ? 160 : 176,
                right: 16,
                height: "144px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "end",
              }}
            >
              <Typography
                variant={cd.title.length <= 45 ? "h6" : "body2"}
                sx={{
                  textShadow: `1px 1px 1px ${theme.palette.background.default};`,
                  display: "-webkit-box",
                  WebkitLineClamp: 4,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {(cd.diskAmount || 1) > 1
                  ? `${cd.title}, Disc ${cd.diskNumber}`
                  : cd.title}
              </Typography>
              <Typography
                variant={
                  cd.artist.length > 15
                    ? "body1"
                    : cd.artist.length >= 10
                      ? "h6"
                      : "h4"
                }
                sx={{
                  textShadow: `1px 1px 1px ${theme.palette.background.default};`,
                }}
              >
                {cd.artist}
              </Typography>
            </div>
          </Box>
        )}
      </ResponsiveDialog>
    </>
  );
};

export default CdDetailsDialog;
