import type { AnyRouter } from "@tanstack/react-router";

// OG screenshots load the frame route in headless Chrome; those aren't visits.
const measurementId = window.location.pathname.startsWith("/app/frame/")
  ? undefined
  : import.meta.env.VITE_GA_MEASUREMENT_ID;

/**
 * Where analytics cookies need opt-in consent: the EEA (with the EU regions
 * that have their own country codes), the UK, Gibraltar and Switzerland. The
 * app shows no consent banner, so visitors here are never measured with
 * cookies.
 */
const CONSENT_REGIONS = [
  ...["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE"],
  ...["GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT"],
  ...["RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"],
  ...["RE", "GP", "MQ", "GF", "YT", "MF", "AX", "GI"],
];

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

// Google's snippet pushes the Arguments object, the only form gtag.js documents.
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer?.push(arguments);
}

// Unset ID ⇒ no-op. Production is the only environment that supplies one.
if (measurementId) {
  window.dataLayer = window.dataLayer ?? [];
  const noAds = {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  };
  gtag("consent", "default", {
    ...noAds,
    analytics_storage: "denied",
    region: CONSENT_REGIONS,
  });
  gtag("consent", "default", { ...noAds, analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", measurementId, {
    send_page_view: false,
    // Tells math3d-next's events apart from math3d-react's in the shared
    // property. Sent with `gtag("set", …)` instead, it reaches no event.
    app: "math3d-next",
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.append(script);
}

/**
 * Sends a page view for the first page and for each change of path. Search
 * params alone (`?overlay=`, say) open dialogs, not pages. A page view after
 * an in-app move to another scene carries the previous title: the scene's
 * title is set once its data loads.
 */
export const trackPageViews = (router: AnyRouter) => {
  if (!measurementId) return;
  // `pathChanged` is true for the first page too.
  router.subscribe("onResolved", ({ pathChanged }) => {
    if (!pathChanged) return;
    gtag("event", "page_view", { page_location: window.location.href });
  });
};
