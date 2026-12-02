"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, useMediaQuery, useTheme } from "@mui/material";
import useAudioStream from "@/app/hooks/use-audio-stream";
import { getVisualization } from "@/app/components/client/spectrum-background/visualizations";

const BAR_COUNT = 16;
const PADDING_X = 4;

/**
 * Thin spectrum drawn only in the iOS home-indicator safe area of the
 * installed PWA. It is portalled to <body>, fixed to the viewport and ignores
 * pointer events, so it does not contribute to layout or scrolling.
 */
const SpectrumStrip = () => {
  const theme = useTheme();
  const isStandalone = useMediaQuery("(display-mode: standalone)");
  const { analyserLeft, analyserRight } = useAudioStream();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!isStandalone) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [isStandalone, portalTarget]);

  useEffect(() => {
    if (!isStandalone || !analyserLeft || !analyserRight) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const leftData = new Uint8Array(analyserLeft.frequencyBinCount);
    const rightData = new Uint8Array(analyserRight.frequencyBinCount);
    const leftTimeDomain = new Uint8Array(0);
    const rightTimeDomain = new Uint8Array(0);
    const color = theme.palette.primary.main;
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const render = getVisualization("bars");
    let animationFrame = 0;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      if (width > 0 && height > 0) {
        analyserLeft.getByteFrequencyData(leftData);
        analyserRight.getByteFrequencyData(rightData);
        ctx.clearRect(0, 0, width, height);
        render({
          ctx,
          width,
          height,
          leftData,
          rightData,
          leftTimeDomain,
          rightTimeDomain,
          sampleRate: analyserLeft.context.sampleRate,
          barCount: BAR_COUNT,
          color: { r, g, b },
          hasAudioSignal: true,
          paddingX: PADDING_X,
        });
      }
      animationFrame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animationFrame);
  }, [
    analyserLeft,
    analyserRight,
    isStandalone,
    portalTarget,
    theme.palette.primary.main,
  ]);

  if (!portalTarget || !isStandalone) return null;

  return createPortal(
    <Box
      aria-hidden="true"
      sx={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        height: "env(safe-area-inset-bottom)",
        zIndex: theme.zIndex.appBar,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
        }}
      />
    </Box>,
    portalTarget,
  );
};

export default SpectrumStrip;
