# p3rk5.com

The source of [p3rk5.com](https://p3rk5.com): one page, four files, no build step.

- `index.html`, `styles.css`, `script.js`, `favicon.svg` are the whole site.
- `CNAME` tells GitHub Pages the site's address. `.nojekyll` tells it to serve the files as they are.

The page sets no cookies, runs no analytics, stores nothing in the browser and loads nothing from other sites.
Its Content-Security-Policy refuses anything that is not one of its own files.

To look at it on your own machine:

```
python3 -m http.server 4173
```

Then open http://localhost:4173.
