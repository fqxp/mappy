# Mappy

Make maps and map sequences with highlighted places (areas, points, labels) for print and
presentations. Mappy runs entirely in the browser; there is no backend.

**Live:** https://fqxp.github.io/mappy/

## Development

Requires Node.js 24 (see `.node-version`).

```bash
npm install
npm run dev        # dev server
npm run check      # type check + lint + tests
npm run build      # production build into dist/
npm run format     # fix formatting and import order
```

## Deployment

Every push to `main` is checked, built and deployed to GitHub Pages by
`.github/workflows/ci.yml`. Pull requests are checked and built but not deployed.

## License

GPL-3.0 — see [LICENSE](LICENSE). Map data © OpenStreetMap contributors (ODbL-1.0).
