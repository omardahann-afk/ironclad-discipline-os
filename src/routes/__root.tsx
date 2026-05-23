import { Outlet, createRootRoute, HeadContent, Scripts, useLocation } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import appCss from "../styles.css?url";
import { AppCtx, initialState, persistToStorage, type AppState } from "../lib/store";
import { BottomNav } from "../components/BottomNav";
import { Toaster } from "../components/ui/sonner";
import { useAiEvents } from "../hooks/useAiEvents";
import { useSupabaseSync } from "../hooks/useSupabaseSync";
import { usePageView } from "../hooks/usePageView";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-display text-7xl">404</h1>
        <p className="mt-2 text-sm text-muted-foreground text-stencil">Off the map. Get back.</p>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#1a1a1d" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "IRONCLAD" },
      { name: "mobile-web-app-capable", content: "yes" },
      { title: "IRONCLAD — Discipline OS" },
      { name: "description", content: "No one's coming. It was always you. AI accountability for serious operators." },
      { property: "og:title", content: "IRONCLAD — Discipline OS" },
      { property: "og:description", content: "No one's coming. It was always you. AI accountability for serious operators." },
      { property: "og:type", content: "website" },
      { name: "twitter:title", content: "IRONCLAD — Discipline OS" },
      { name: "twitter:description", content: "No one's coming. It was always you. AI accountability for serious operators." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/2f189069-232c-48ce-8383-5e4ad216b438/id-preview-04b9a509--6b7292ec-76e9-4c39-84c2-019f0ed171c9.lovable.app-1776822202249.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/2f189069-232c-48ce-8383-5e4ad216b438/id-preview-04b9a509--6b7292ec-76e9-4c39-84c2-019f0ed171c9.lovable.app-1776822202249.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16.png" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
      { rel: "icon", type: "image/png", sizes: "512x512", href: "/icon-512.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const [state, setState] = useState<AppState>(initialState);

  // Persist key fields to localStorage so hard-refresh doesn't reset onboarding
  useEffect(() => {
    persistToStorage(state);
  }, [state.onboarded, state.lastLockInDate, state.name, state.currentStreak, state.bestStreak, state.startDate, state.tone, state.threshold]);
  const loc = useLocation();

  const isAuthRoute = loc.pathname === "/" || loc.pathname === "/auth";
  const showNav =
    state.onboarded &&
    !isAuthRoute &&
    loc.pathname !== "/onboarding" &&
    loc.pathname !== "/lockin" &&
    loc.pathname !== "/livecoach";

  return (
    <AppCtx.Provider value={{ state, setState }}>
      <SupabaseSyncBridge />
      <AiEventsBridge />
      <PageViewBridge />
      <div className="mx-auto max-w-md min-h-dvh">
        <div className={showNav ? "pb-28" : ""}>
          <Outlet />
        </div>
        {showNav && <BottomNav />}
      </div>
      <Toaster
        position="top-center"
        theme="dark"
        toastOptions={{
          style: {
            background: "oklch(0.17 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
            color: "oklch(0.95 0.01 270)",
          },
        }}
      />
    </AppCtx.Provider>
  );
}

// Must live inside AppCtx.Provider to read state via useApp().
function AiEventsBridge() {
  useAiEvents();
  return null;
}

function SupabaseSyncBridge() {
  useSupabaseSync();
  return null;
}

function PageViewBridge() {
  usePageView();
  return null;
}
