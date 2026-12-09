# LogicStack

Objective comparisons and benchmarks for AI and productivity software

A zero-database affiliate publication engine. Markdown and a JSON config compile into plain HTML/CSS with minimal browser JavaScript. Node dependencies are build-time only; hosting needs no server, database, or API keys.

## Quick start

Use Node 22+:

```sh
npm ci
npm run publish
npm test
npm run preview
```

Open http://127.0.0.1:8017. `PORT=8080 npm run preview` selects another port. All deployable files are in `dist/`; preview and deploy that directory, not the repository root.

## Structure

```text
config/site.json                  # Brand, canonical URL, affiliate map, Pinterest settings
content/articles/*.md             # Canonical Markdown + YAML article sources
templates/{index,article,disclosure}.html
assets/{style.css,theme.js,main.js,favicon.svg}
scripts/build.js                  # HTML, sitemap, RSS, build-time affiliate injection
scripts/generate-pins.js          # Satori + resvg PNGs and Pinterest CSV
scripts/validate.js               # Links, slugs, metadata, feeds, PNG and CSV checks
scripts/pipeline.test.js          # Authoring/escaping regression tests
AGENT_SPEC.md                     # Exact agent authoring/publishing contract
.github/workflows/deploy.yml      # Build/check/deploy on main
vercel.json                      # Static Vercel build configuration
netlify.toml                     # Static Netlify configuration
dist/
  index.html
  disclosure.html
  articles/[slug].html
  assets/*
  sitemap.xml
  rss.xml
  robots.txt
  pins/[slug]-pin-{1,2}.png
  pins/pinterest-upload-manifest.csv
```

## Commands

- `npm run build`: compile Markdown into dist pages, sitemap, RSS, and assets. Fails on invalid frontmatter or broken affiliate slugs.
- `npm run pins`: two 1000×1500 PNGs per article plus the CSV. Bundled Inter font files and prebuilt resvg binaries require no system fonts, Canvas, browser, or OS graphics setup. Works offline after dependency installation.
- `npm run validate`: check the completed dist tree, including all affiliate references, local links/anchors, metadata, feeds, image dimensions, and CSV URLs/limits.
- `npm run publish`: build + Pins + validation. This never uploads to the npm registry or pushes Git.
- `npm test`: regression checks for schema, unsafe input, affiliate injection, and CSV escaping.

The generated site works without JavaScript; JavaScript enhances live search, category filters, persisted dark mode, and TOC highlighting. Search and categories combine. No external fonts, analytics, or third-party browser scripts are fetched.

## Configure once

Edit `config/site.json`. `siteName`, `tagline`, and `siteUrl` propagate to templates, canonical URLs, OpenGraph, JSON-LD, feeds, and manifest URLs. Current siteUrl is `https://uselogicstack.com`. Both the apex and www hostnames are attached to the Vercel project. The fallback Vercel hostname is `https://logicstack-virid.vercel.app`. SiteUrl supports a repository subpath for GitHub Pages.

`affiliateLinks` uses clean ordinary vendor homepage URLs for reclaim, motion, meetgeek, and notion. Replace them with approved affiliate tracking URLs when available. `affiliateNames` controls generated button labels. These values are public; no secret keys belong here. Any `<a data-affiliate="reclaim">` gets its href and sponsored/nofollow/blank attributes during compilation, so links work without JS.

Leave `pinterestVerificationCode` empty until you have the code. When set, every page includes `<meta name="p:domain_verify" content="...">`. Enter only the code, not the whole meta tag. Rebuild and deploy, then finish claiming the website in Pinterest. The verification code is public metadata.

`pinterestBoards` maps exact category strings to board names. New configured categories automatically appear as homepage filters. `pinterestWatermark` controls the Pin footer branding (currently `uselogicstack.com`); it does not change destination URLs. The watermark matches the canonical custom domain.

## Add an article

Follow [AGENT_SPEC.md](AGENT_SPEC.md) for the full schema. Copy an existing Markdown source, change filename and slug together, supply all required frontmatter, write the body, then run `npm run publish` and `npm test`. The home card, category filter, article page, TOC, RSS item, sitemap URL, both Pins, and CSV rows are generated automatically. Informational articles can set both affiliate fields to null. The included comparison is documentation-based; no fabricated hands-on benchmarks are presented.

## Pinterest pipeline

Pin 1 is a slate comparison/verdict design; Pin 2 is an off-white problem/benefit design using `pin_hook`, falling back to excerpt. Source text is fitted to the template; exceptionally long display text is truncated. CSV titles max out at 100 characters and descriptions at 500. Descriptions combine the excerpt, optional keywords, and relevant hashtags. Thumbnail is blank because these are images.

The UTF-8 CSV has exactly: `Title`, `Media URL`, `Pinterest Board`, `Thumbnail`, `Description`, `Link`. Cells are correctly quoted, and spreadsheet formula prefixes are neutralized. Media URLs resolve to `siteUrl/pins/...png`, not `/dist/pins/`, because dist is the hosting root. Destination links resolve to `siteUrl/articles/[slug].html`.

Deploy the generated site before importing the CSV; Pinterest must be able to fetch each public PNG. In Pinterest Business on desktop, use Settings → Import content → Upload CSV/TXT. Pinterest's current documentation calls the board header `Pinterest board`; if your importer enforces its sample's exact casing, rename the requested `Pinterest Board` header accordingly. Batch at most 200 rows per upload. The generator retains the complete manifest; split larger files with a CSV-aware tool.

All articles include OpenGraph type/title/description/url/image, publication/modification times, and JSON-LD Article. These prepare Article Rich Pins; visibility depends on Pinterest fetching the deployed pages. No traffic or approval is guaranteed, and no Pins are posted automatically.

References: [Pinterest CSV requirements](https://help.pinterest.com/en-gb/business/article/bulk-upload-video-pins), [Article Rich Pin metadata](https://dev.pinterest.com/docs/web-features/article-rich-pins/).

## Deploy

### Vercel

`vercel.json` sets install to `npm ci`, build to `npm run publish`, and output to `dist`. Run `vercel link --yes`, then `vercel deploy --prod`. Connect the GitHub repo in Vercel (or use `vercel git connect`) for automatic Vercel deployments on future pushes. Never commit `.vercel/` or tokens.

The `*.vercel.app` hostname is assigned by Vercel and needs no registrar DNS records. A future custom domain must be added to the project; use Vercel's returned domain-specific records rather than guessed A/CNAME targets.

### GitHub Pages

The included workflow runs `npm install && npm run build && npm run pins`, validates and tests, then deploys dist using the official Pages artifact/deploy actions on main. Enable repository Settings → Pages → Source: GitHub Actions. No deployment token secret is required. For Pages as the primary host, set siteUrl to the exact Pages URL (including `/logicstack` for project Pages). If Vercel remains primary, keep its canonical URL; the Pages copy's canonical tags will point to Vercel.

### Netlify

Connect the repo; the included config sets `npm run publish` and publish directory `dist`. Or upload the already-built dist directory.

## Reproducibility and limits

Commit package-lock.json. Native resvg is a prebuilt npm package for common macOS/Linux/Windows platforms; builds use no database or network after dependency installation. CI uses Node 22 Linux. Product facts are dated in each article, not refreshed by a rebuild. Validation checks local destinations and declared affiliate mappings, not external vendor uptime or tracking-account eligibility. Account login, repository setup, and hosting access are required for deployment.

## Autonomous publishing guard

`node scripts/auto-publish-guard.js` validates with `npm run publish` and `npm test`, enforces one new article and the scheduled article format, then adds/commits/pushes to main. The commit message is `chore(auto): publish new comparison article`. If this checkout is linked to Vercel, it then deploys there using the existing CLI login; GitHub Pages deploys automatically on push.

Only one new Markdown draft and additions to affiliateLinks/affiliateNames are eligible. Staged, unrelated, existing-article, and concurrent edits are preserved and rejected. On validation failure, the guard uses `git checkout -- .` and `git clean -fd content/articles/` only after proving the rollback is confined to that draft/config. It rebuilds the previous valid sources afterward. Push/deployment failures do not discard a completed commit.

`node scripts/auto-publish-guard.js --dry-run` runs validation without Git mutations or deployment. The scheduler test can equivalently use the private `.git/logicstack-auto-publish-dry-run` marker. The last guard receipt lives in `.git/logicstack-auto-publish-last-run.json`. A lock prevents simultaneous guard runs, and dead-process locks are reclaimed.

The OpenClaw job uses `0 9 */2 * *` in America/Los_Angeles, with no time staggering. This is 09:00 on odd-numbered calendar days; month boundaries can produce a one-day interval, so it is not an exact 48-hour timer. The local machine, OpenClaw gateway, model authentication, GitHub credentials, and Vercel login must remain available. A successful build proves format and asset correctness, not the truth of an LLM's product claims; the agent must still research current primary sources under AGENT_SPEC.md.

## Affiliate monetization

- `npm run audit-links` ranks unmonetized/unrecognized destinations by unique article count (frontmatter CTAs and explicit `data-affiliate` links are counted once per article). Detection is heuristic: UTM tags alone do not establish affiliate tracking, and custom tracking paths can need manual review. Suggested `/affiliates` routes and PartnerStack searches are discovery shortcuts, not verified program eligibility.
- `npm run set-link -- <slug> '<approved-https-url>'` updates an existing tool, builds, tests, commits only `config/site.json`, and pushes to `origin main`. Quote URLs containing shell characters such as `&`. Omit arguments for interactive prompts.
- The helper requires a clean main branch matching origin/main. Build/test failures stop before committing; push failures retain the local commit for inspection/retry. It never force-pushes or includes unrelated changes. No affiliate URL is changed until you supply one.

Google Search Console verification is configured with `googleVerificationCode` in `config/site.json` (code only). The build includes its `google-site-verification` meta tag in every HTML page’s head. `dist/sitemap.xml` is served at `/sitemap.xml` and referenced by the generated `robots.txt`; validation checks both.

Google HTML verification files live in `public/` and are copied to the site root on every build. Keep these files after verification succeeds. HTML-file verification and HTML-meta-tag verification are separate Search Console methods.
