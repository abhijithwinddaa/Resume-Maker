import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "./auth";
import App from "./App";
import { ThemeProvider } from "./components/ThemeProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import { initAnalytics, trackPageView } from "./utils/analytics";
import { registerServiceWorker } from "./utils/swRegister";
import { initPerformanceMonitoring } from "./utils/performanceMonitor";
import { initErrorMonitoring } from "./utils/errorMonitoring";
import { installPreloadRecovery } from "./utils/preloadRecovery";
import "./i18n";
import "./index.css";

const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string;

// Recover automatically when a deployment invalidates lazy-loaded chunk URLs.
// In a build this file's own URL carries a hash, so it identifies the build.
installPreloadRecovery(import.meta.url);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider publishableKey={CLERK_KEY}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);

// Register service worker for PWA/offline caching (production only)
registerServiceWorker();

// Initialize traffic and product analytics in production. The app shows
// people's resumes, so recordings must not contain any text.
initAnalytics({ recording: "text-hidden" });
trackPageView(window.location.pathname);

// Error reports (no-op without VITE_SENTRY_DSN); the SDK itself loads when idle.
initErrorMonitoring();

// Defer performance monitoring to idle time
if ("requestIdleCallback" in window) {
  window.requestIdleCallback(() => initPerformanceMonitoring());
} else {
  setTimeout(initPerformanceMonitoring, 2000);
}
