# tallao stage: notes for coding agents

- `src/` holds the engine, the Svelte `Player`, the `<tallao-stage>` element and the site
  (`src/site/`, `src/demo/`). After a change: `pnpm check` (fails on warnings), `pnpm test`,
  `pnpm build`; `pnpm test:render` for anything that changes frames (pixel references per
  platform in `test/pixels/`).
- Writing scenes: the `tallao-stage` skill in `skills/tallao-stage/SKILL.md`.
- The published site is `dist/` (pages.yml): `index.html`, `playground.html`, `element.html`.
  After changing them, build and measure them with the tallao kit's inspector (needs
  `axe-core` and a tallao release with `ux`):

  ```bash
  pnpm build && rm -f dist/render.html
  npx tallao ux --serve dist --url / --url /playground.html --url /element.html
  ```

  Every page must stay at 0 errors (`ux/baseline.json`; the `site-ux` CI job fails otherwise).
  Read `ux/out/report.md`: contrast in dark and light, touch targets, sideways scroll at 320px, a
  visible focus ring on every Tab stop, a scroller the keyboard cannot reach, motion under
  reduced motion. Never raise a number in `ux/baseline.json` to make the job pass.
- In Git Bash on Windows, prefix with `MSYS_NO_PATHCONV=1`, or `--url /` becomes a Windows path.
- Do not commit, push or open a pull request unless asked; never push to `main`.
