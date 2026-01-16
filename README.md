PDV Electron scaffold
PDV Electron — X-Gênesis

This project is a port of the original Python PDV + RPA system to Electron/Node.

Quick start

1. Install dependencies:

```bash
cd "C:\Users\Xandy\Desktop\X-Gênesis\pdv-electron"
npm install
```

2. Run the app (development):

```bash
npm start
```

3. Run the simulator (CLI):

```bash
npm run simulador
```

Build Windows installer (recommended on a build machine)

1. Install dev deps for builder (one-time):

```bash
npm install --save-dev electron-builder
```

2. Run packager (creates installer / packages):

```bash
npm run dist
```

Notes

- `electron-builder` requires appropriate code signing and build environment to create final installers.
- The `simulador` uses `dados/log_financeiro.xlsx` — keep a backup when testing.

If you want, I can prepare a CI config to build releases automatically.
