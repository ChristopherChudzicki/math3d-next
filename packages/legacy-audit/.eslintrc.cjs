module.exports = {
  overrides: [
    {
      // Pass 3 is a CLI that Node runs directly (type stripping), which needs
      // `.ts` import paths; its pixel and PRNG loops need loops and bitwise ops.
      files: ["src/pass3/**"],
      rules: {
        "import/extensions": ["error", "ignorePackages", { ts: "always" }],
        "no-restricted-syntax": "off",
        "no-continue": "off",
        "no-await-in-loop": "off",
        "no-bitwise": "off",
        "no-console": "off",
      },
    },
    {
      // Pass 4's browser driver, which Node runs directly.
      files: ["src/pass4/roundtrip.ts"],
      rules: {
        "import/extensions": ["error", "ignorePackages", { ts: "always" }],
        "no-restricted-syntax": "off",
        "no-await-in-loop": "off",
        "no-console": "off",
      },
    },
    {
      // Pass 4's browser page, which Vite builds against the app's own
      // sources and dependencies (src/pass4/roundtrip.ts).
      files: ["src/pass4/page/**"],
      rules: {
        "import/no-extraneous-dependencies": "off",
      },
    },
  ],
};
