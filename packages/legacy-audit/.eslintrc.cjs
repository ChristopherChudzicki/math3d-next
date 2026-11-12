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
  ],
};
