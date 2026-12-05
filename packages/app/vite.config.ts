import path from "node:path";
import { defineConfig } from "vitest/config";
import { visualizer } from "rollup-plugin-visualizer";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { Schema, ValidateEnv } from "@julr/vite-plugin-validate-env";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import type { PluginOption } from "vite";
import { realpathSync } from "node:fs";
import { markdown } from "./vite-plugins/markdown/plugin.ts";
import { compileHelpDoc } from "./vite-plugins/help-docs/compileHelpDoc.ts";
import { csp } from "./vite-plugins/csp/plugin.ts";

/**
 * Identify which checkout this server serves, so the e2e suite can refuse to
 * run against another checkout's server (git worktrees share the backend and
 * can inherit each other's ports; see global.setup.ts in app-tests-e2e).
 * Dev/preview servers only — production is a static build on a CDN, which
 * never runs these hooks.
 */
const checkoutIdentity = (): PluginOption => {
  // realpath'd so symlinked checkout paths compare equal.
  const checkoutRoot = realpathSync(path.resolve(import.meta.dirname, "../.."));
  const addHeader: import("vite").Connect.NextHandleFunction = (
    _req,
    res,
    next,
  ) => {
    res.setHeader("X-Checkout-Root", checkoutRoot);
    next();
  };
  return {
    name: "checkout-identity",
    configureServer(server) {
      server.middlewares.use(addHeader);
    },
    configurePreviewServer(server) {
      server.middlewares.use(addHeader);
    },
  };
};

// Derive server host/port from APP_BASE_URL so local dev and CI can share
// the same config without hardcoding math3d.localhost. `yarn start` loads it
// from .env.development / .env; CI sets it in the job environment.
const appUrl = new URL(process.env.APP_BASE_URL ?? "http://localhost:3000");

// Only when a token is present: `yarn build` runs tokenless in e2e.yml and in
// the rc dry_run, and the jsdom vitest project inherits this plugins array.
const sentryPlugins = (): PluginOption[] => {
  const authToken = process.env.SENTRY_ORG_TOKEN;
  if (!authToken) return [];
  // A token means this is a release build, so an incomplete upload config is a
  // bug: `errorHandler` below would otherwise reduce it to a warning.
  const release = process.env.VITE_APP_VERSION;
  const project = process.env.SENTRY_PROJECT;
  if (!release || !project) {
    const missing = [
      !release && "VITE_APP_VERSION",
      !project && "SENTRY_PROJECT",
    ].filter(Boolean);
    throw new Error(
      `SENTRY_ORG_TOKEN is set but source-map upload is misconfigured (missing: ${missing.join(", ")}); Sentry would show minified stack traces for this release.`,
    );
  }
  // An org token carries its own org, which is why no SENTRY_ORG is needed; the
  // plugin skips the org requirement on exactly this prefix.
  if (!authToken.startsWith("sntrys_")) {
    throw new Error(
      "SENTRY_ORG_TOKEN must be a Sentry organization auth token (prefix `sntrys_`); other token types also need an org slug, which this build does not supply.",
    );
  }
  return [
    sentryVitePlugin({
      project,
      authToken,
      release: { name: release },
      // The plugin throws by default; a Sentry outage must not fail a release.
      errorHandler: (err) => {
        // eslint-disable-next-line no-console
        console.warn("Sentry source map upload failed:", err);
      },
    }),
  ];
};

export default defineConfig({
  server: {
    port: Number(appUrl.port) || 3000,
    // The exact port is load-bearing: backend CORS/CSRF trust and Playwright's
    // server-reuse probe both key on it. Fail loudly rather than silently
    // serving on port+1.
    strictPort: true,
    host: appUrl.hostname,
    allowedHosts: [appUrl.hostname],
  },
  // `vite preview` inherits host/allowedHosts from `server` but not port, so
  // derive it here too to keep the port single-sourced from APP_BASE_URL.
  preview: {
    port: Number(appUrl.port) || 3000,
    strictPort: true,
  },
  plugins: [
    ValidateEnv({
      VITE_API_BASE_URL: Schema.string(),
      VITE_LEGACY_APP_BASE_URL: Schema.string(),
      VITE_ISSUE_URL: Schema.string(),
      VITE_CONTACT_EMAIL: Schema.string(),
      VITE_SITE_ORIGIN: Schema.string(),
      VITE_APP_VERSION: Schema.string.optional(),
      VITE_DISPLAY_AUTH_FLOWS: Schema.string.optional(),
      // Offer sign-in through allauth's dummy provider, which mints a session
      // from an unsigned payload. The backend installs that provider only when
      // IS_DEPLOYMENT is false; this keeps the button out of deployed bundles.
      VITE_ENABLE_DUMMY_AUTH: Schema.string.optional(),
      VITE_SENTRY_DSN: Schema.string.optional(),
      VITE_GA_MEASUREMENT_ID: Schema.string.optional(),
      // Serve the app against @math3d/mock-api instead of a real backend.
      VITE_USE_MSW: Schema.string.optional(),
    }),
    // Options live in tsr.config.json, shared with `yarn workspace app generate-routes`.
    // Must precede react().
    tanstackRouter(),
    react(),
    visualizer({
      filename: "dist/stats.html",
      template: "sunburst",
      open: true,
      gzipSize: true,
    }),
    markdown({
      query: "help-doc",
      compile: compileHelpDoc({
        docsRoot: path.resolve(
          import.meta.dirname,
          "./src/app/pages/HelpPage/docs",
        ),
      }),
    }),
    checkoutIdentity(),
    csp(),
    ...sentryPlugins(),
  ],
  build: {
    // Uploaded to Sentry AND shipped to the CDN — math3d is open source.
    sourcemap: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    projects: [
      {
        // The app's jsdom tests. Inline projects inherit this file's plugins
        // and resolve (react, the @/ alias, validate-env). The worker tests
        // live in a separate workerd project (vitest.worker.config.ts) and are
        // excluded here so they don't run under jsdom.
        test: {
          name: "jsdom",
          globals: true,
          // RTK's dev checks warn on wall-clock time, so a GC pause or CPU contention
          // fails a test via failOnConsole. Real slowness fails every attempt.
          retry: { count: 2, condition: /InvariantMiddleware took \d+ms/ },
          setupFiles: ["./src/setupTests.ts"],
          environment: "jsdom",
          env: {
            VITE_DISPLAY_AUTH_FLOWS: "true",
            VITE_ENABLE_DUMMY_AUTH: "true",
          },
          exclude: ["**/playwright/**", "./src/worker/**"],
          include: ["./src/**/*.{test,spec}.{ts,tsx}"],
          css: {
            include: /\*.module.css/,
            modules: {
              classNameStrategy: "non-scoped",
            },
          },
        },
      },
      {
        // Build-time plugin code runs in Node, not the browser, and needs
        // none of the app's plugins.
        extends: false,
        test: {
          name: "node",
          globals: true,
          environment: "node",
          include: ["./vite-plugins/**/*.spec.ts"],
        },
      },
      "./vitest.worker.config.ts",
    ],
  },
});
