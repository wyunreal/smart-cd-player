"use client";

import { Box } from "@mui/material";
import { keyframes } from "@mui/material/styles";

const playingBar = keyframes`
  0%, 100% {
    transform: scaleY(0.35);
  }
  50% {
    transform: scaleY(1);
  }
`;

const PlayingIndicator = ({ size = 20 }: { size?: number }) => {
  const barWidth = Math.max(2, Math.round(size / 6));
  const gap = Math.max(1, Math.round(size / 10));
  const height = (size * 2) / 3;

  return (
    <Box
      component="span"
      role="img"
      aria-label="Playing"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: `${gap}px`,
        width: size,
        height: size,
        color: "primary.main",
        flexShrink: 0,
      }}
    >
      {[0, 1, 2].map((index) => (
        <Box
          key={index}
          component="span"
          sx={{
            width: barWidth,
            height,
            borderRadius: `${barWidth}px`,
            backgroundColor: "currentColor",
            transformOrigin: "bottom",
            animation: `${playingBar} ${
              0.8 + index * 0.15
            }s ease-in-out ${index * 0.12}s infinite`,
            "@media (prefers-reduced-motion: reduce)": {
              animation: "none",
              transform: "scaleY(0.6)",
            },
          }}
        />
      ))}
    </Box>
  );
};

export default PlayingIndicator;
