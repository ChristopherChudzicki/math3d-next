module.exports = {
  overrides: [
    {
      // CLIs that Node runs directly (type stripping), which needs `.ts`
      // import paths, and the modules they import; pass 3's pixel and PRNG
      // loops need loops and bitwise ops.
      files: ["src/pass3/**", "src/pass4/roundtrip.ts", "src/pass4/io.ts"],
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
      // Pass 4's browser page, which Vite builds against the app's own
      // sources and dependencies (src/pass4/roundtrip.ts).
      files: ["src/pass4/page/**"],
      rules: {
        "import/no-extraneous-dependencies": "off",
      },
    },
  ],
};
