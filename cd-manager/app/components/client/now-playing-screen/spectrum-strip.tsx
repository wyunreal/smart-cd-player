"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, useMediaQuery, useTheme } from "@mui/material";
import useAudioStream from "@/app/hooks/use-audio-stream";
import {
  getVisualization,
  visualizationStyles,
  type VisualizationStyle,
} from "@/app/components/client/spectrum-background/visualizations";
import {
  emitVisualizationChange,
  loadVisualization,
  nextVisualization,
  saveVisualization,
  SPECTRUM_VISUALIZATION_EVENT,
} from "@/app/components/client/spectrum-background/visualization-state";

const BAR_COUNT = 16;
const PADDING_X = 4;

/**
 * Thin spectrum drawn at the bottom of the installed PWA. It covers the iOS
 * home-indicator safe area plus 16px of the page, overlapping content with a
 * higher z-index. It is portalled to <body> and fixed to the viewport, so it
 * does not contribute to layout or scrolling. Tapping it cycles the same
 * visualization styles as the player spectrum.
 */
const SpectrumStrip = () => {
  const theme = useTheme();
  const isStandalone = useMediaQuery("(display-mode: standalone)");
  const { analyserLeft, analyserRight } = useAudioStream();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [visualization, setVisualization] =
    useState<VisualizationStyle>("bars");

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    setVisualization(loadVisualization());

    const sync = (event: Event) => {
      const next = (event as CustomEvent<VisualizationStyle>).detail;
      if (visualizationStyles.includes(next)) {
        setVisualization(next);
      }
    };

    window.addEventListener(SPECTRUM_VISUALIZATION_EVENT, sync);
    return () =>
      window.removeEventListener(SPECTRUM_VISUALIZATION_EVENT, sync);
  }, []);

  const handleChangeVisualization = useCallback(() => {
    const next = nextVisualization(visualization);
    setVisualization(next);
    saveVisualization(next);
    emitVisualizationChange(next);
  }, [visualization]);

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
    const leftTimeDomain = new Uint8Array(analyserLeft.fftSize);
    const rightTimeDomain = new Uint8Array(analyserRight.fftSize);
    const color = theme.palette.primary.main;
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const render = getVisualization(visualization);
    let animationFrame = 0;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      if (width > 0 && height > 0) {
        analyserLeft.getByteFrequencyData(leftData);
        analyserRight.getByteFrequencyData(rightData);
        analyserLeft.getByteTimeDomainData(leftTimeDomain);
        analyserRight.getByteTimeDomainData(rightTimeDomain);

        let maxVal = 0;
        for (let i = 0; i < leftData.length; i++) {
          if (leftData[i] > maxVal) maxVal = leftData[i];
          if (maxVal >= 5) break;
        }
        if (maxVal < 5) {
          for (let i = 0; i < rightData.length; i++) {
            if (rightData[i] > maxVal) maxVal = rightData[i];
            if (maxVal >= 5) break;
          }
        }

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
          hasAudioSignal: maxVal >= 5,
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
    visualization,
  ]);

  if (!portalTarget || !isStandalone) return null;

  return createPortal(
    <Box
      role="button"
      tabIndex={0}
      aria-label={`Change spectrum style. Current: ${visualization}`}
      onClick={handleChangeVisualization}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleChangeVisualization();
        }
      }}
      sx={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        height: "calc(env(safe-area-inset-bottom) + 16px)",
        zIndex: theme.zIndex.appBar + 1,
        pointerEvents: "auto",
        cursor: "pointer",
        touchAction: "manipulation",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
        overflow: "hidden",
        backgroundColor: theme.vars.palette.section.background,
        "&:focus-visible": {
          outline: `2px solid ${theme.palette.primary.main}`,
          outlineOffset: -2,
        },
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      />
    </Box>,
    portalTarget,
  );
};

export default SpectrumStrip;
