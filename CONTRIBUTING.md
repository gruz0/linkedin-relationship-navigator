# Contributing to Common Ground

Thanks for helping improve Common Ground. Contributions should preserve its central promise: useful relationship analysis without sending a LinkedIn export to a server.

## Prerequisites

- [Bun](https://bun.sh/) 1.3.14
- Google Chrome, only when regenerating showcase images

## Local setup

```bash
bun install
bun run dev
```

Use the fictional demo workspace for normal development. Do not add real LinkedIn exports, personal contact details, or message history to the repository.

## Validation setup

The paid-feature waitlist is an experiment. Both entry points link to one Tally form.

- The published form URL is in `src/validation.ts`. Keep a hidden field named `source` in the form. The landing and real-workspace links send `source=landing` and `source=workspace` respectively. Keep the price in both offers aligned with the form.
- Umami loads only on the production site at `gruz0.github.io`, using the configured website ID in `src/analytics.ts`. Development and local preview builds do not send events.
- The experiment counts `get_started_hero`, `get_started_bottom`, `demo_selected`, `free_selected`, `real_export_loaded`, and waitlist clicks from each source. `real_export_loaded` fires only after the ZIP is parsed successfully. Tally submissions are measured in Tally by the `source` field. No archive contents, names, counts, or workspace data are sent as event properties.
- Use submitted Tally rows for waitlist conversion, not waitlist-click events. Compare `source=workspace` submissions with successful real exports; review `source=landing` submissions separately. Check one real submission from each source after release before interpreting the numbers.

## Project scripts

| Command | Purpose |
| --- | --- |
| `bun run build` | Type-check and create a production build |
| `bun run check` | Check formatting, lint rules, unused code, and dependencies |
| `bun run check:fix` | Apply safe Biome formatting and lint fixes |
| `bun run dev` | Start the Vite development server |
| `bun run format` | Format supported files with Biome |
| `bun run lint` | Run the Biome linter |
| `bun run preview` | Preview the production build locally |
| `bun run test` | Run the test suite once |
| `bun run capture:showcase` | Recreate fictional-demo assets and the GitHub and Open Graph previews |

## Favicons

`public/favicon.svg` is the source. The `.ico`, the PNG icons and `manifest.webmanifest` next to it are generated from it: do not edit them by hand. After changing the SVG, run this from the [`faviconka`](https://github.com/gruz0/faviconka) repo (a sibling of this one) and look at the result:

```bash
bun run faviconka <path to this repo>/public/favicon.svg --base '%BASE_URL%'
```

Without cloning it, the [browser version of Faviconka](https://gruz0.github.io/faviconka/?utm_source=linkedin-relationship-navigator&utm_medium=contributing) does the same: drop in the SVG, download the files and unpack them into `public/`.

## Before submitting a change

Run the same essential checks used by continuous deployment:

```bash
bun run check
bun run test
bun run build
```

Add or update tests when behavior changes. Keep dependencies pinned to exact versions and commit `bun.lock` when dependency resolution changes. Biome configuration preserves the project’s single-quote, semicolon-as-needed style; Knip should pass without blanket suppressions.

Pull requests targeting `master` run these quality checks automatically. Merges to `master` update the Release Please pull request. Merging that release pull request creates a version tag and GitHub release, then builds and deploys that exact release to GitHub Pages.

Release Please uses Conventional Commit prefixes to determine the next version: `fix:` creates a patch release, `feat:` creates a minor release, and a `!` or `BREAKING CHANGE:` footer creates a major release. Configure a `RELEASE_PLEASE_TOKEN` repository secret so automated release pull requests trigger the required CI workflow; the workflow falls back to `GITHUB_TOKEN` for repositories that do not require that check.

## Product and privacy conventions

- Keep archive parsing and personal data in the browser.
- Treat Privacy mode as presentation-layer masking, not file sanitization.
- Preserve honest distinctions between known data and inferred or missing data.
- Keep public demo data entirely fictional.
- Never commit a personal archive or an unmasked personal-data screenshot.
- Only publish a real-data capture with the data owner’s explicit approval after reviewing it in Privacy mode.
- Avoid describing “no messages found” as proof that no conversation happened elsewhere.

## Regenerating showcase images

With Google Chrome installed, run:

```bash
bun run capture:showcase
```

The script starts Common Ground on port 4173, drives the deterministic fictional demo with Playwright, replaces the supporting images in `public/showcase`, and composes the GitHub (`1280×640`) and Open Graph (`1200×630`) previews from the tracked privacy-safe overview.

The six Common Ground images in `screenshots` are reviewed captures from the repository owner’s real archive with Privacy mode enabled. The two LinkedIn export images are reviewed instructional captures. They are deliberately not regenerated by the public script because their sources are private. Do not replace them with unreviewed personal-data captures.

## Deployment

The workflow in `.github/workflows/ci.yml` validates pull requests against `master`. The workflow in `.github/workflows/release.yml` maintains the Release Please pull request and deploys GitHub Pages only after that pull request is merged and a release is created. A manual release run can rebuild and redeploy an existing `vMAJOR.MINOR.PATCH` tag.

Pull requests should pass both tests and the production build. A change should not require secrets or a server to use the core application.
