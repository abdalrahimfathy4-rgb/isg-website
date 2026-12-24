# ISG website — static build

Staging preview of the ISG (Integrated Scientific Group) website.

* `index.html` — Arabic site (RTL), root.
* `en/` — English mirror (LTR).
* `assets/` — CSS, JS, images, and `assets/data/prices.js` (generated: it carries no
  amounts until the price list is approved).
* No build step is needed to host: this folder is the deployable site (GitHub Pages ready).
* Source generator lives outside this folder (`gen/`), not required for hosting.
* All pages carry `noindex, nofollow`: this is a private staging preview, not the
  live site. `robots.txt` allows crawling so that tag is actually read, and points
  at `sitemap.xml` (both are production-shaped; the switch to indexable pages is a
  one-line change in gen/config.py once the owner approves). isg-egy.com is untouched.
