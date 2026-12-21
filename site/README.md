# Coral documentation

Run these commands from the repository root with Node.js 24 or newer:

```bash
npm ci --prefix site
npm run dev --prefix site
npm run build --prefix site
npm run preview --prefix site
```

Open the local URL with `/coral/` appended. The built site is in `site/dist/`.

Landing, navigation, and component pages live in `site/src/content/docs/`. Edit the platform guides in `docs/`, the protocol reference in `schemas/`, the mock guide in `test_files/protocol-mock/`, and release notes in `CHANGELOG.md`. Astro imports these pages at startup and resolves their repository-relative links. Restart the dev server to pick up source edits. The component pages link to the documentation maintained in each component repository.

The site reuses `public/coral-orange.svg`. The Dualistic mark and workflow screenshot are from the Dualistic website. See [the CORAL platform article](https://www.dualistic.it/blog/coral_platform_dealii-x/).

The Pages build runs on pull requests, including PRs that target another feature branch. After a successful documentation build for a PR from this repository, the **Publish documentation website** workflow deploys its preview to `https://2listic.github.io/coral/pr<NUMBER>/`. The build summary links to that URL. Closing or merging the PR removes its preview on the next deployment. While a new build is pending, the URL can still show the last published revision. Draft PRs from this repository also get previews.

The publishing workflow runs from `main` and deploys a single artifact containing the [production site](https://2listic.github.io/coral/) and the previews for open PRs. It reuses the previously deployed preview if a PR has no newer successful build. A weekly production build refreshes the artifact used for this purpose. Forks can run the documentation build without publishing to the shared Pages origin.

To reproduce the preview path locally, run `CORAL_PREVIEW_PR=376 npm run dev --prefix site` and open `/coral/pr376/`.
