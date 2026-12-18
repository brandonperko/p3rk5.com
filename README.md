# p3rk5.com

The source of [p3rk5.com](https://p3rk5.com): one page, no build step.

- `index.html`, `styles.css` and `script.js` are the whole page. The logo is drawn inside `index.html` and takes its colours from `styles.css`.
- `favicon.svg`, `favicon-32.png` and `apple-touch-icon.png` are the site's icon. `og.png` is the picture shown when the address is shared.
- `CNAME` tells GitHub Pages the site's address. `.nojekyll` tells it to serve the files as they are.

The page sets no cookies, runs no analytics, stores nothing in the browser and loads nothing from other sites.
Its Content-Security-Policy refuses anything that is not one of its own files.

To look at it on your own machine:

```
python3 -m http.server 4173
```

Then open http://localhost:4173.
