/* p3rk5 · the moving parts.
   Nothing here saves anything, sends anything, or asks another site for anything. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const systemLight = window.matchMedia('(prefers-color-scheme: light)');

  /* ── Light and dark ─────────────────────────────────────────────
     Follows the system. The terminal's theme command flips it for this visit only. */
  const themeMeta = $('meta[name="theme-color"]');
  const currentTheme = () => root.dataset.theme || (systemLight.matches ? 'light' : 'dark');

  function paintTheme() {
    if (themeMeta) themeMeta.content = currentTheme() === 'light' ? '#f4f6f9' : '#090b0f';
    backdrop.repaint();
  }
  function toggleTheme() {
    root.dataset.theme = currentTheme() === 'light' ? 'dark' : 'light';
    paintTheme();
    return currentTheme();
  }

  /* ── The weather behind the page ────────────────────────────────
     Dark (Tide) is still water: now and then a drop lands and its rings spread and fade, and the
     pointer leaves a trail of small rings. Light (Frost) is slow snow, which drifts aside for the
     pointer. Both fade toward the bottom of the window. For anyone who asks for less motion, each
     is a still picture. */
  const backdrop = (() => {
    const canvas = $('#grid');
    const ctx = canvas.getContext('2d');
    const TAU = Math.PI * 2;
    const REACH = 130;              /* how far from the pointer snow moves aside */
    let w = 0, h = 0, ink = '', scene = 'water';
    let frame = 0, then = 0;
    const ptr = { x: -999, y: -999, on: false, lastX: -999, lastY: -999, lastT: 0 };

    const rand = (a, b) => a + Math.random() * (b - a);
    /* Full strength at the top of the window, a little under half at the bottom. */
    const fadeAt = (y) => 1 - 0.55 * Math.min(1, Math.max(0, y / h));

    /* Water. A drop is a place where rings start. Each ring grows, slows and fades. */
    const drops = [];
    let nextDrop = 0;
    /* Rings spread less far on a narrow window, so a phone's screen isn't all rings. */
    const span = () => Math.min(1, Math.max(0.55, w / 1100));
    function addDrop(x, y, reach, life, strength, rings, born) {
      if (drops.length >= 48) drops.shift();
      drops.push({ x, y, reach, life, strength, rings, born });
    }
    function drawDrop(d, age) {
      const fade = fadeAt(d.y) * d.strength;
      for (let i = 0; i < d.rings; i++) {
        const t = age - i * 0.15;   /* each ring sets off a little after the one before */
        if (t <= 0 || t >= 1) continue;
        ctx.strokeStyle = `rgba(${ink}, ${(0.46 * (1 - t) * (1 - t) * (1 - i * 0.22) * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.reach * t * (2 - t), 0, TAU);
        ctx.stroke();
      }
    }
    /* A few drops already under way, so the water is never empty when it first shows. */
    function seedWater(now) {
      drops.length = 0;
      for (let i = 0; i < 5; i++) {
        const life = rand(4400, 6400);
        addDrop(rand(0, w), rand(0, h), rand(110, 210) * span(), life, rand(0.75, 1), 3, now - life * rand(0.08, 0.6));
      }
      nextDrop = now + rand(500, 1400);
    }
    function drawWater(now) {
      if (now >= nextDrop) {
        addDrop(rand(0, w), rand(0, h), rand(110, 210) * span(), rand(4400, 6400), rand(0.75, 1), 3, now);
        nextDrop = now + rand(800, 1900);
      }
      ctx.lineWidth = 1;
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        const age = (now - d.born) / d.life;
        if (age >= 1 + d.rings * 0.15) { drops.splice(i, 1); continue; }
        drawDrop(d, age);
      }
    }
    /* The still picture: the same few drops every time, caught part way. */
    function stillWater() {
      const SPOTS = [[0.14, 0.2, 0.5], [0.8, 0.12, 0.34], [0.46, 0.58, 0.62], [0.92, 0.66, 0.42], [0.24, 0.84, 0.3], [0.63, 0.3, 0.2]];
      ctx.lineWidth = 1;
      for (const [fx, fy, age] of SPOTS) {
        drawDrop({ x: fx * w, y: fy * h, reach: 170 * span(), strength: 1, rings: 3 }, age);
      }
    }

    /* Snow. Each flake falls slowly and sways. The bigger ones are small crystals that turn. */
    let flakes = [];
    function newFlake(y) {
      const size = rand(0.8, 2.3);
      return {
        x: rand(0, w), y, size,
        fall: 7 + size * 7 + rand(0, 5),          /* px a second: the bigger ones look nearer, so fall faster */
        sway: rand(8, 22), rate: rand(0.25, 0.7), phase: rand(0, TAU),
        alpha: 0.3 + size * 0.2,
        crystal: size > 1.75 && Math.random() < 0.7, turn: rand(0, TAU), spin: rand(-0.35, 0.35),
        dx: 0, dy: 0,
      };
    }
    /* About one flake for every patch of window this size. Flakes already falling stay where they are. */
    function fitFlakes() {
      const want = Math.round(Math.min(130, (w * h) / 17000));
      while (flakes.length < want) flakes.push(newFlake(rand(0, h)));
      flakes.length = want;
    }
    function drawSnow(now, dt) {
      const t = now / 1000;
      ctx.fillStyle = ctx.strokeStyle = `rgb(${ink})`;
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      const ease = Math.min(1, dt * 4);
      for (const f of flakes) {
        f.y += f.fall * dt;
        if (f.y > h + 10 || f.x > w + 30) { f.x = rand(0, w); f.y = f.y > h + 10 ? -10 : f.y; f.dx = f.dy = 0; }
        const bx = f.x + Math.sin(t * f.rate + f.phase) * f.sway;
        /* Flakes near the pointer ease away from it, and ease back once it has gone. */
        let tx = 0, ty = 0;
        if (ptr.on) {
          const ex = bx - ptr.x, ey = f.y - ptr.y;
          const d = Math.sqrt(ex * ex + ey * ey) || 1;
          if (d < REACH) {
            const k = (1 - d / REACH) * (1 - d / REACH) * 34;
            tx = ex / d * k;
            ty = ey / d * k;
          }
        }
        f.dx += (tx - f.dx) * ease;
        f.dy += (ty - f.dy) * ease;
        const x = bx + f.dx, y = f.y + f.dy;
        ctx.globalAlpha = f.alpha * fadeAt(y);
        ctx.beginPath();
        if (f.crystal) {
          const arm = f.size * 2.1;
          for (let i = 0; i < 3; i++) {
            const a = f.turn + t * f.spin + i * TAU / 6;
            const ax = Math.cos(a) * arm, ay = Math.sin(a) * arm;
            ctx.moveTo(x - ax, y - ay);
            ctx.lineTo(x + ax, y + ay);
          }
          ctx.stroke();
        } else {
          ctx.arc(x, y, f.size, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* One frame of whichever scene the theme calls for. */
    function paint(now, dt) {
      ctx.clearRect(0, 0, w, h);
      if (scene === 'snow') drawSnow(now, dt);
      else if (lessMotion.matches) stillWater();
      else drawWater(now);
    }
    /* About thirty frames a second is plenty for something this slow. */
    function tick(now) {
      frame = requestAnimationFrame(tick);
      const gap = now - then;
      if (gap < 30) return;
      then = now;
      if (gap > 2000 && scene === 'water') seedWater(now);   /* back from another tab */
      paint(now, Math.min(0.05, gap / 1000));
    }

    function readTheme() {
      ink = getComputedStyle(root).getPropertyValue('--weather').trim() || '128, 174, 255';
      scene = currentTheme() === 'light' ? 'snow' : 'water';
    }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitFlakes();
      paint(performance.now(), 0);
    }
    /* After the theme changes: the other scene, in the other colour. */
    function repaint() {
      readTheme();
      const now = performance.now();
      if (scene === 'water') seedWater(now);
      paint(now, 0);
    }

    function start() {
      readTheme();
      w = window.innerWidth;
      h = window.innerHeight;
      seedWater(performance.now());
      resize();
      window.addEventListener('resize', resize);
      if (lessMotion.matches) return;

      window.addEventListener('pointermove', (e) => {
        ptr.x = e.clientX;
        ptr.y = e.clientY;
        ptr.on = true;
        if (scene !== 'water') return;
        /* A small ring every so often along the pointer's path, like a finger drawn through water. */
        const now = performance.now();
        const far = Math.hypot(e.clientX - ptr.lastX, e.clientY - ptr.lastY);
        if (far > 56 || (far > 8 && now - ptr.lastT > 420)) {
          addDrop(e.clientX, e.clientY, rand(30, 50), 1500, 0.8, 2, now);
          ptr.lastX = e.clientX;
          ptr.lastY = e.clientY;
          ptr.lastT = now;
        }
      }, { passive: true });
      /* A click or a tap lands like a drop. */
      window.addEventListener('pointerdown', (e) => {
        if (scene === 'water') addDrop(e.clientX, e.clientY, rand(90, 130), 2600, 1, 3, performance.now());
      }, { passive: true });
      const gone = () => { ptr.on = false; };
      document.addEventListener('pointerleave', gone);
      window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') gone(); }, { passive: true });
      window.addEventListener('pointercancel', gone, { passive: true });
      window.addEventListener('blur', gone);

      then = performance.now();
      frame = requestAnimationFrame(tick);
    }

    return { start, repaint };
  })();

  /* ── Letters that decode themselves ─────────────────────────── */
  const GLYPHS = '01<>/\\[]{}#$%&*+=_';
  function scramble(el, ms = 800) {
    if (lessMotion.matches || el.dataset.busy) return;
    const final = el.dataset.text || (el.dataset.text = el.textContent);
    el.dataset.busy = '1';
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const shown = Math.floor(p * final.length);
      let out = '';
      for (let i = 0; i < final.length; i++) {
        const c = final[i];
        out += i < shown || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
      else { el.textContent = final; delete el.dataset.busy; }
    };
    requestAnimationFrame(step);
  }

  /* ── The pretend terminal ───────────────────────────────────────
     It is the site's way around. A place's name is the id of the part of the page it goes to,
     so "otto" scrolls to #otto. To add a place: a line here, a row and a button in index.html,
     and a command below. */
  const PLACES = [
    ['projects', 'both apps, side by side'],
    ['stonefold', 'budget and planner'],
    ['otto', 'Mac window layouts'],
    ['code', 'get Otto\'s source'],
    ['privacy', 'what this site keeps'],
  ];

  function terminal() {
    const box = $('#term'), out = $('#term-out'), log = $('#term-log'), places = $('#term-places'),
      form = $('#term-form'), input = $('#term-input');
    if (!box || !form || !log) return;
    const history = [];
    let at = 0;

    const add = (node) => { log.appendChild(node); return node; };
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const say = (text, cls) => add(el('div', 'tl' + (cls ? ' ' + cls : ''), text));
    function sayLink(label, href, note) {
      const row = el('div', 'tl row');
      const a = el('a', '', label);
      a.href = href;
      if (/^https:/.test(href)) a.rel = 'noopener noreferrer';
      row.append(a, el('span', 'dim', note));
      return add(row);
    }
    const goTo = (id) => {
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: lessMotion.matches ? 'auto' : 'smooth', block: 'start' });
    };
    const list = () => PLACES.forEach(([name, note]) => sayLink(name + '/', '#' + name, note));
    const tidy = (name) => (name || '').replace(/^\.?\//, '').replace(/\/$/, '');

    const commands = {
      help() {
        say('ls               every place on this site');
        say('projects         both apps, side by side');
        say('stonefold        the budget and planner');
        say('otto             the Mac window app');
        say('code             where to get Otto\'s code');
        say('privacy          what this site keeps');
        say('whoami           what this site knows about you');
        say('theme            flip light and dark');
        say('clear            wipe this window');
      },
      ls: list,
      projects() {
        sayLink('stonefold/', '#stonefold', 'budget and planner');
        sayLink('otto/', '#otto', 'Mac window layouts');
        say('Scrolling to both.', 'ok');
        goTo('projects');
      },
      stonefold() {
        say('Your budget, planner, calendar, reminders and notes, together.');
        say('Works offline and encrypts your data. No servers.');
        sayLink('stonefoldapp.com', 'https://stonefoldapp.com', 'its own site');
        say('Scrolling to its card.', 'ok');
        goTo('stonefold');
      },
      otto() {
        say('One small menu bar app for the Mac that does the work of four.');
        say('Scrolling to its card. Type code for the source.', 'ok');
        goTo('otto');
      },
      code() {
        say('git clone https://github.com/brandonperko/otto.git');
        say('Scrolling to the download.', 'ok');
        goTo('code');
      },
      git() { commands.code(); },
      privacy() {
        say('No cookies. No analytics. Nothing kept in your browser.');
        say('Scrolling to the rest.', 'ok');
        goTo('privacy');
      },
      open(name) {
        const place = tidy(name);
        if (PLACES.some(([known]) => known === place)) commands[place]();
        else say('open what? Try: open otto', 'err');
      },
      cd(name) { commands.open(name); },
      whoami() {
        say('visitor');
        say('No cookies and no analytics here, so that is all this site knows.', 'dim');
      },
      theme() { say('theme: ' + toggleTheme(), 'ok'); },
      clear() {
        log.textContent = '';
        if (places) places.hidden = true;
      },
      sudo() { say('Nice try.', 'err'); },
      exit() { say('There is no leaving. Scroll down instead.', 'dim'); },
    };

    function run(raw) {
      const text = raw.trim().slice(0, 60);
      if (!text) return;
      const row = el('div', 'tl cmd');
      row.append(el('span', 'prompt', '~ $'), document.createTextNode(' ' + text));
      add(row);
      history.push(text);
      at = history.length;

      const [first, ...rest] = text.toLowerCase().split(/\s+/);
      const name = tidy(first);
      if (Object.prototype.hasOwnProperty.call(commands, name)) commands[name](...rest);
      else {
        say('command not found: ' + first, 'err');
        say('Type help for the list.', 'dim');
      }
      out.scrollTop = out.scrollHeight;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      run(input.value);
      input.value = '';
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (!history.length) return;
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[at] || '';
    });
    $$('[data-cmd]', box).forEach((b) => b.addEventListener('click', () => run(b.dataset.cmd)));
    /* A click on the window's empty space puts the cursor in the prompt, as a terminal would. */
    out.addEventListener('click', (e) => {
      if (!e.target.closest('a') && !String(window.getSelection())) input.focus({ preventScroll: true });
    });
  }

  /* ── Cards that tilt toward the pointer ─────────────────────── */
  function tilt() {
    $$('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        if (lessMotion.matches) return;
        card.style.setProperty('--ry', ((x - 0.5) * 5).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((0.5 - y) * 5).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ── Copy button ────────────────────────────────────────────── */
  function copyButtons() {
    $$('[data-copy]').forEach((btn) => {
      const label = btn.textContent;
      btn.addEventListener('click', async () => {
        const source = document.getElementById(btn.dataset.copy);
        if (!source) return;
        let said = 'Copied';
        try {
          await navigator.clipboard.writeText(source.textContent);
        } catch (err) {
          /* No clipboard access: select the text and try the older way. If that fails too,
             the text stays selected so the visitor can copy it themselves. */
          const range = document.createRange();
          range.selectNodeContents(source);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          let ok = false;
          try { ok = document.execCommand('copy'); } catch (err2) { ok = false; }
          if (ok) sel.removeAllRanges();
          else said = 'Selected';
        }
        btn.textContent = said;
        btn.classList.add('done');
        setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
      });
    });
  }

  /* ── Fade things in as they scroll into view ────────────────── */
  function reveals() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window) || lessMotion.matches) {
      items.forEach((n) => n.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((n) => io.observe(n));
  }

  /* ── Go ─────────────────────────────────────────────────────── */
  backdrop.start();
  systemLight.addEventListener('change', paintTheme);

  $$('[data-scramble="load"]').forEach((n) => {
    scramble(n, 1100);
    n.addEventListener('pointerenter', () => scramble(n, 600));
  });
  $$('[data-scramble="hover"]').forEach((n) => {
    const host = n.closest('a') || n;
    host.addEventListener('pointerenter', () => scramble(n, 450));
    host.addEventListener('focus', () => scramble(n, 450));
  });

  terminal();
  tilt();
  copyButtons();
  reveals();
})();
