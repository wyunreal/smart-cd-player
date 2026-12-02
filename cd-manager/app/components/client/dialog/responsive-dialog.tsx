import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import React from "react";
import useTheme from "@mui/material/styles/useTheme";
import useMediaQuery from "@mui/material/useMediaQuery";
import { DialogContextProvider } from "./dialog-context";
import { TransitionProps } from "@mui/material/transitions";
import {
  AppBar,
  DialogTitle,
  IconButton,
  Slide,
  type SxProps,
  type Theme,
} from "@mui/material";
import { CloseIcon } from "@/app/icons";
import type {} from "@mui/material/themeCssVarsAugmentation";
import useResizeObserver from "@/app/hooks/use-resize-observer";

const PADDING = 16;
const TITLE_BAR_HEIGHT = 64;

type FullScreenDialogProps = {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  forcedHeight?: number;
  noHeader?: boolean;
  noPadding?: boolean;
  noScroll?: boolean;
  headless?: boolean;
  adaptToContentInMobile?: boolean;
  /** Selector for the element that should receive focus after the open transition. */
  autoFocusSelector?: string;
  children: React.ReactNode;
};

const Transition = React.forwardRef(function Transition(
  props: TransitionProps & {
    children: React.ReactElement;
  },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

const ResponsiveDialog = ({
  title,
  isOpen,
  onClose,
  forcedHeight,
  noHeader,
  noPadding,
  noScroll,
  headless,
  adaptToContentInMobile,
  autoFocusSelector,
  children,
}: FullScreenDialogProps) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const { height, resizeRef } = useResizeObserver();
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = React.useState<{
    height: number;
    offsetTop: number;
  } | null>(null);

  const mobileAdapt = isMobile && adaptToContentInMobile;

  // MUI locks the body, but the dashboard scroll container is <main>. Without
  // this, a scroll gesture inside the dialog can chain to the page behind it.
  React.useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const previousOverflow = main.style.overflow;
    const previousOverscrollBehavior = main.style.overscrollBehavior;
    const previousTouchAction = main.style.touchAction;
    main.style.overflow = "hidden";
    main.style.overscrollBehavior = "none";
    main.style.touchAction = "none";

    return () => {
      main.style.overflow = previousOverflow;
      main.style.overscrollBehavior = previousOverscrollBehavior;
      main.style.touchAction = previousTouchAction;
    };
  }, [isOpen]);

  // iOS can still chain a touch scroll past an overflow-hidden ancestor. Allow
  // touch scrolling only when the gesture starts inside the dialog's scroll
  // container; block it everywhere else while the dialog is open.
  React.useEffect(() => {
    if (!isOpen) return;

    const blockBackgroundTouch = (event: TouchEvent) => {
      const container = scrollContainerRef.current;
      if (
        container &&
        event.target instanceof Node &&
        container.contains(event.target)
      ) {
        return;
      }
      event.preventDefault();
    };

    document.addEventListener("touchmove", blockBackgroundTouch, {
      passive: false,
    });
    return () => {
      document.removeEventListener("touchmove", blockBackgroundTouch);
    };
  }, [isOpen]);

  React.useEffect(() => {
    if (!isMobile || typeof window === "undefined") return;

    const visualViewport = window.visualViewport;
    if (!visualViewport) return;

    const update = () => {
      setViewport({
        height: visualViewport.height,
        offsetTop: visualViewport.offsetTop,
      });
    };

    update();
    visualViewport.addEventListener("resize", update);
    visualViewport.addEventListener("scroll", update);

    return () => {
      visualViewport.removeEventListener("resize", update);
      visualViewport.removeEventListener("scroll", update);
    };
  }, [isMobile]);

  const mobileContainerSx: SxProps<Theme> =
    isMobile && (mobileAdapt || viewport)
      ? {
          "& .MuiDialog-container": {
            ...(mobileAdapt ? { alignItems: "flex-end" } : {}),
            ...(viewport
              ? {
                  position: "fixed",
                  left: 0,
                  right: 0,
                  top: `${viewport.offsetTop}px`,
                  height: `${viewport.height}px`,
                }
              : {}),
          },
        }
      : {};

  return (
    <DialogContextProvider>
      <Dialog
        fullScreen={isMobile && !adaptToContentInMobile}
        open={isOpen}
        onClose={onClose}
        TransitionComponent={Transition}
        transitionDuration={350}
        TransitionProps={{
          onEntered: () => {
            if (!autoFocusSelector) return;
            document
              .querySelector<HTMLElement>(autoFocusSelector)
              ?.focus();
          },
        }}
        sx={{
          ...mobileContainerSx,
          "& .MuiDialog-paper": isMobile
            ? mobileAdapt
              ? {
                  margin: 0,
                  width: "100%",
                  maxHeight: "90%",
                  borderRadius: "16px 16px 0 0",
                  backgroundColor: theme.vars.palette.section.background,
                }
              : { borderRadius: 0, overflow: "hidden" }
            : {
                width: "600px",
                height:
                  forcedHeight ??
                  height + (headless ? 0 : TITLE_BAR_HEIGHT) + 3 * PADDING,
                maxHeight: "90vh",
                transition: "height 0.5s",
                overflow: "hidden",
                backgroundColor: theme.vars.palette.section.background,
              },
        }}
      >
        {headless ? null : !noHeader ? (
          <AppBar position="relative">
            <DialogTitle id="customized-dialog-title">{title}</DialogTitle>
            <IconButton
              aria-label="close"
              onClick={onClose}
              sx={() => ({
                position: "absolute",
                right: 8,
                top: 12,
              })}
            >
              <CloseIcon />
            </IconButton>
          </AppBar>
        ) : (
          <Box position="relative">
            <IconButton
              aria-label="close"
              onClick={onClose}
              sx={() => ({
                position: "absolute",
                right: 12,
                top: 12,
                zIndex: 100,
              })}
            >
              <CloseIcon />
            </IconButton>
          </Box>
        )}
        <Box
          ref={scrollContainerRef}
          sx={{
            backgroundColor: theme.vars.palette.section.background,
            paddingY:
              isMobile && noPadding ? 0 : isMobile ? "16px" : `${PADDING}px`,
            paddingX:
              isMobile && noPadding
                ? 0
                : isMobile
                  ? "16px"
                  : `${2 * PADDING}px`,
            paddingBottom:
              isMobile && !noPadding
                ? "calc(16px + env(safe-area-inset-bottom))"
                : undefined,
            minHeight: isMobile ? (mobileAdapt ? "50px" : 0) : "300px",
            flex: isMobile && !mobileAdapt ? 1 : undefined,
            overflowY: (isMobile && noPadding) || noScroll ? "hidden" : "auto",
            overscrollBehavior: "contain",
            display: "flex",
            flexDirection: "column",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            "&::-webkit-scrollbar": {
              display: "none",
            },
            [theme.breakpoints.up("md")]: {
              minHeight: 0,
            },
          }}
        >
          <div style={{ height: "auto" }} ref={resizeRef}>
            {children}
          </div>
        </Box>
      </Dialog>
    </DialogContextProvider>
  );
};

export default ResponsiveDialog;
