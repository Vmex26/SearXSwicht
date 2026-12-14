export default {
  sourceDir: ".",
  artifactsDir: "dist",
  ignoreFiles: [
    "dist",
    "dist/**",
    "web-ext-artifacts",
    "web-ext-artifacts/**",
    "node_modules",
    "node_modules/**",
    ".git",
    ".git/**",
    ".github",
    ".github/**",
    "tests",
    "tests/**",
    "docs",
    "docs/**",
    "package.json",
    "package-lock.json",
    "web-ext-config.mjs",
    "README.md",
    "LICENSE",
    "PRIVACY.md",
    "CHANGELOG.md",
    "CONTRIBUTING.md",
    "SECURITY.md",
    ".gitignore",
    ".editorconfig",
    "icons/icon.svg",
    "icons/icon-256.png"
  ],
  build: {
    overwriteDest: true
  }
};
