# Publishing this build (staging preview)

## Target
- Owner: `abdalrahimfathy4-rgb` (the connected GitHub account)
- Repo name: `isg-website`
- Description: `ISG - Integrated Scientific Group: company website (Arabic RTL + English), static build for GitHub Pages`
- Visibility: **public** (required: GitHub Pages on a private repo needs a paid plan)
- Branch: `main`, source folder: repository root, no build step, no Jekyll (`.nojekyll` included)
- Expected URL: `https://abdalrahimfathy4-rgb.github.io/isg-website/` (Arabic) and `/en/` (English)

## Upload
Upload the contents of this folder to the repo root, including the dotfile `.nojekyll`.
Then Settings → Pages → Build and deployment → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.

## The one settings file
`gen/config.py` (source side, not shipped) holds every switch:

| setting | now | meaning |
| --- | --- | --- |
| `SITE_URL` | `""` | empty = staging: no canonical tag. Set to the Pages URL when it goes live. |
| `NOINDEX` | `True` | adds `noindex,nofollow` to all 57 pages and `Disallow: /` to robots.txt. |
| `SHOW_PRICES` | `False` | the built `assets/data/prices.js` carries **no amounts** while False. |

After editing: `cd gen && python3 build.py`, then re-upload the changed files.
Price figures live in `gen/catalog.py` (never in the published folder while unapproved).

## Guards currently in the build
- `noindex, nofollow` on every page; `robots.txt` disallows everything.
- No money amounts anywhere in the published files (only the currency labels).
- A visible staging strip at the top of every page: "نسخة تجريبية للمراجعة — غير منشورة على الموقع الرسمي".
- Nothing here touches or links to the live isg-egy.com as a dependency; images and copy are copies, not hotlinks.

## When it is cleared
1. `SITE_URL = "https://abdalrahimfathy4-rgb.github.io/isg-website"`.
2. For indexing: `NOINDEX = False`.
3. For approved prices: put the real list in `gen/catalog.py`, `SHOW_PRICES = True`.
4. `python3 build.py`, re-upload, verify `/robots.txt` and one page's `<meta name="robots">`.

## Not in this build yet
- Catalogue PDFs (needs the real files).
- Separate article pages for the news items.
- An embedded map (address plus "open on the map" link instead).
