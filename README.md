# p3rk5.com

The source of [p3rk5.com](https://p3rk5.com): one page, no build step.

- `index.html`, `styles.css` and `script.js` are the whole page. The logo is drawn inside `index.html` and takes its colours from `styles.css`.
- The page is one terminal. Each place (`stonefold`, `otto`, `code`, `privacy`) is a section in `index.html` that is printed under the prompt when its name is typed or tapped. With scripts off, every section shows, in order. To add a place, follow the note at the top of `<main>` in `index.html`.
- Three koi swim behind the page, drawn by `script.js` on a layer of their own. Typing `koi` sends them off and calls them back, and a tap on empty screen feeds them. For anyone who asks for less motion they stay away unless asked for, and then hold still.
- Typing `night` in the dark look stands a city behind the page, drawn by `script.js` on a layer of its own under the dots: the same city every time, in the page's own blue and green. Typed again, or after `home`, the lights go off. It is for the dark look only: typed in the light one it turns the page dark first, and it steps out whenever the page is light. For anyone who asks for less motion it holds still.
- The koi and the city never share the page. While the city is up the koi are away, and they come back by themselves when its lights go off or the page turns light, unless they had been sent off. Typing `koi` while the city is up turns its lights off and calls the koi.
- Typing `ice` or `lily` in the light look lays one of two things on the pond, drawn by `script.js` on a layer of its own over the koi: thin ice that grows in from the window's edges, under which a koi is a shadow and which a tap cracks, or lily pads and blossoms that drift, hide the koi under them and are nudged by the ripple a tap sends out. One at a time, the same every time. Typed again, or after `home`, it goes. They are for the light look only: typed in the dark one they turn the page light first, and they step out whenever the page is dark. For anyone who asks for less motion they hold still.
- `favicon.svg`, `favicon-32.png` and `apple-touch-icon.png` are the site's icon. `og.png` is the picture shown when the address is shared.
- `koi/index.html` is a separate calm koi pond page at p3rk5.com/koi/, one self-contained file. It keeps the screen awake while it is open, with the Screen Wake Lock and a tiny silent video. Nothing on the main page links to it.
- `city/index.html` is its sibling, a dark city skyline at night at p3rk5.com/city/: one self-contained file that keeps the screen awake the same way. Nothing on the main page links to it.
- `CNAME` tells GitHub Pages the site's address. `.nojekyll` tells it to serve the files as they are.

The page sets no cookies, runs no analytics, stores nothing in the browser and loads nothing from other sites.
Its Content-Security-Policy refuses anything that is not one of its own files.

To look at it on your own machine:

```
python3 -m http.server 4173
```

Then open http://localhost:4173.

Before publishing, run `python3 check.py`. It looks for script errors, anything loaded from another site, anything kept in the browser, leftover test code, light colours that don't match, and places that aren't wired up. After publishing, `python3 check.py --live` also checks that p3rk5.com is serving these files.
