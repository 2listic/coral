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

The Pages workflow checks builds on pull requests and publishes from `main`. Its publishing source is GitHub Actions under **Settings → Pages**. The project URL is [2listic.github.io/coral](https://2listic.github.io/coral/).
