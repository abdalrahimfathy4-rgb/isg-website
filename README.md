# ISG website — static build

Staging preview of the ISG (Integrated Scientific Group) website.

* `index.html` — Arabic site (RTL), root.
* `en/` — English mirror (LTR).
* `assets/` — CSS, JS, images, and `assets/data/prices.js` (generated: it carries no
  amounts until the price list is approved).
* No build step is needed to host: this folder is the deployable site (GitHub Pages ready).
* Source generator lives outside this folder (`gen/`), not required for hosting.
* All pages carry `noindex, nofollow`, and `robots.txt` disallows crawling: this is a
  private staging preview, not the live site. isg-egy.com is untouched.
