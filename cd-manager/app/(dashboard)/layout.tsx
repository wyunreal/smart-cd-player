"use client";

import * as React from "react";
import { DashboardLayout } from "@toolpad/core/DashboardLayout";
import { PageContainer } from "@toolpad/core/PageContainer";
import { useActivePage } from "@toolpad/core/useActivePage";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/app/util/routes";
import SidebarFooterAccount, {
  ToolbarAccountOverride,
} from "./sidebar-footer-account";
import { useTheme } from "@mui/material";
import MainActions from "../components/client/main-actions";
import { DataRepositoryProvider } from "@/app/providers/data-repository";
import { CdSelectionProvider } from "@/app/providers/cd-selection-context";
import { AudioStreamProvider } from "@/app/providers/audio-stream-provider";
import SpectrumStrip from "@/app/components/client/now-playing-screen/spectrum-strip";
import MediaSessionBridge from "@/app/components/client/media-session-bridge";
import { CdListDrawerProvider } from "@/app/components/client/now-playing-screen/now-playing-cd-list-context";

const NoPageHeader = () => null;

export default function Layout(props: { children: React.ReactNode }) {
  const theme = useTheme();
  const pathname = usePathname();
  const activePage = useActivePage();

  // The root page is labelled "Now playing" in the navigation, but it's the
  // app home, so its breadcrumb should read "Home".
  const breadcrumbs = React.useMemo(
    () =>
      activePage?.breadcrumbs.map((breadcrumb) =>
        breadcrumb.path === "/" ? { ...breadcrumb, title: "Home" } : breadcrumb,
      ),
    [activePage],
  );

  const isHome = pathname === ROUTES.HOME;
  const showSpectrumStrip =
    pathname === ROUTES.HOME ||
    pathname === ROUTES.PLAYER ||
    pathname === ROUTES.COLLECTION;

  return (
    <AudioStreamProvider>
      <CdSelectionProvider>
        <DataRepositoryProvider>
          <CdListDrawerProvider>
            <MediaSessionBridge />
            {showSpectrumStrip && <SpectrumStrip />}
            <DashboardLayout
          slots={{
            toolbarAccount: ToolbarAccountOverride,
            sidebarFooter: SidebarFooterAccount,
            toolbarActions: MainActions,
          }}
          sx={{
            height: "calc(100dvh - env(safe-area-inset-bottom))",
            "& nav .MuiListItem-root .MuiListItemIcon-root": {
              minWidth: "38px",
              marginTop: "3px",
            },
            "& .MuiDrawer-paper": {
              borderRight: 0,
              "& .MuiListItem-root": {
                marginBottom: 2,
              },
              "& .Mui-selected": {
                backgroundColor: theme.vars.palette.navigation.background,
                color: theme.vars.palette.primary.main,
                "& .MuiListItemIcon-root": {
                  color: theme.vars.palette.primary.main,
                },
              },

              "& .MuiListItemButton-root:hover": {
                backgroundColor: theme.vars.palette.navigation.background,
                [theme.breakpoints.down("md")]: {
                  backgroundColor: "inherit",
                },
              },
              "&& .MuiTouchRipple-child": {
                backgroundColor: theme.vars.palette.primary.main,
              },
            },
            "& .MuiAppBar-root": {
              boxShadow:
                "0px 2px 4px -1px rgba(0,0,0,0.2),0px 4px 5px 0px rgba(0,0,0,0.14),0px 1px 10px 0px rgba(0,0,0,0.12)",
            },
            "& .MuiToolbar-root": {
              position: "relative",
            },
            "& main": {
              backgroundColor: theme.vars.palette.section.background,
            },
            "& .MuiAvatar-root": {
              color: theme.vars.palette.primary.main,
              background: theme.vars.palette.primary.light,
            },
          }}
        >
            <PageContainer
              maxWidth={false}
              sx={
                isHome
                  ? {
                      px: { xxl: 0 },
                      "& > .MuiStack-root": { my: { xxl: 0 } },
                    }
                  : {
                      maxWidth: {
                        lg: 1440,
                        xl: 1800,
                        xxl: 2400,
                      },
                    }
              }
              breadcrumbs={breadcrumbs}
              slots={
                pathname === ROUTES.HOME ? { header: NoPageHeader } : undefined
              }
            >
              {props.children}
            </PageContainer>
          </DashboardLayout>
          </CdListDrawerProvider>
        </DataRepositoryProvider>
      </CdSelectionProvider>
    </AudioStreamProvider>
  );
}
