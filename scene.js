/* The pixel-art room at the top of the page: a small backend that keeps running.
   Requests leave the laptop, a load balancer shares them between two API servers,
   and each server talks to the database. Break one server and traffic uses the other.
   It is drawn on a 190x50 canvas that CSS enlarges 4 times, so 1 unit = 1 "pixel". */
(() => {
  const canvas = document.getElementById('room');
  const c = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLight = () => document.documentElement.dataset.theme === 'light';
  const box = (color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  // Draw a sprite from rows of letters. Each letter is a colour in `colors`; '.' is empty.
  function sprite(rows, colors, x, y, flip = false) {
    rows.forEach((row, dy) => [...row].forEach((k, dx) => {
      if (k !== '.') box(colors[k], x + (flip ? row.length - 1 - dx : dx), y + dy);
    }));
  }

  const HEAD = [
    '..HHHHHHHH..', '.HHHHHHHHHH.', 'HHHHHHHHHHHH', 'HHHHSSHHHHHH', 'HHSSSSSSSSHH', 'HHBBSSSSBBHH',
    'HHSESSSSESHH', 'HHSESSSSESHH', 'HHPSSSSSSPHH', 'HHSSSMMSSSHH', 'HHHSSSSSSHHH', 'HHHHSSSSHHHH'
  ];
  const SKIN = { H: '#2a1b2e', S: '#d99a6c', B: '#4a2c2f', E: '#1b1220', P: '#e58a78', M: '#a8453f' };
  const BUG = ['..........K.', '...BBBB..K..', '..BBDBBB.K..', '.BBBBBBBKKK.', '.BDBBBDBKWK.', '.BBBBBBBKKK.'];
  const LEGS = ['..K..K..K...', '.K..K..K....'];
  const BUG_COLORS = { B: '#ff6f61', D: '#3a1320', K: '#8d86a0', W: '#ffffff' };
  const GLYPHS = {
    0: '111101101101111', 2: '111001111100111', 3: '111001111001111', 5: '111100111001111',
    O: '111101101101111', K: '101101110101101',
    A: '111101111101101', P: '111101111100100', I: '111010010010111', D: '110101101101110', B: '110101110101110', ' ': '000000000000000'
  };
  function write(text, color, x, y) {
    [...text].forEach((ch, n) => [...GLYPHS[ch]].forEach((bit, i) => {
      if (bit === '1') box(color, x + n * 4 + i % 3, y + Math.floor(i / 3));
    }));
  }

  /* ---- what the room shows ---- */
  const hourInPune = () => Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' }));
  const skyAt = h => h >= 7 && h < 17 ? { bands: ['#79c3f2', '#96d2f6', '#b9e3f8'], city: '#7d92b8', lit: '#dff1ff', sun: '#fff3b0' }
    : (h >= 17 && h < 19) || (h >= 5 && h < 7) ? { bands: ['#7a62c9', '#e5829b', '#ffb27a'], city: '#4b3a6e', lit: '#ffd98a', sun: '#ffe08a' }
    : { bands: ['#151a3d', '#1d2450', '#2a3268'], city: '#0e1130', lit: '#ffd98a', sun: '#eef0ff', night: true };

  let hour = hourInPune(), frame = 0;
  const bug = { x: 60, dir: 1, wait: 0, flat: 0 };

  /* ---- the backend ---- */
  // Cables as corner points. A request follows IN to its server, then OUT to the database.
  const FORK = [100, 38];
  const IN = [[[92, 38], FORK, [105, 38]], [[92, 38], FORK, [100, 17], [133, 17], [133, 21]]];
  const OUT = [[[113, 44], [113, 47], [163, 47], [163, 43]], [[141, 32], [153, 32]]];
  const servers = [{ up: true }, { up: true }];
  const graph = Array(28).fill(3); // the last 28 readings on the wall monitor
  let requests = [], next = 0, served = 0;

  // Load balancer: take turns, but skip any server that is down.
  function pick() {
    for (let i = 0; i < servers.length; i++) {
      const n = (next + i) % servers.length;
      if (servers[n].up) { next = n + 1; return n; }
    }
    return -1; // nothing is healthy
  }

  // The point `dist` pixels along a cable, or null once past its end.
  function pointAt(path, dist) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.abs(bx - ax) + Math.abs(by - ay);
      if (dist <= len) return [ax + Math.sign(bx - ax) * dist, ay + Math.sign(by - ay) * dist];
      dist -= len;
    }
    return null;
  }

  function moveRequests() {
    if (frame % 4 === 0) requests.push({ server: pick(), dist: 0, stage: 'in' });
    requests = requests.filter(q => {
      q.dist += 3;
      if (q.server < 0) return q.dist <= 12; // no server left: it fails at the fork
      if (q.stage === 'in' && !servers[q.server].up) { // its server died on the way: retry on the other
        q.server = pick();
        q.dist = Math.min(q.dist, 8);
        return true;
      }
      if (pointAt((q.stage === 'in' ? IN : OUT)[q.server], q.dist)) return true;
      if (q.stage === 'out') { served++; return false; }
      q.stage = 'out';
      q.dist = 0;
      return true;
    });
    if (frame % 6 === 0) {
      graph.shift();
      graph.push(servers.some(v => v.up) ? Math.min(6, 2 + served + frame % 3) : 0);
      served = 0;
    }
  }

  function cable(path, color) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      box(color, Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax) + 1, Math.abs(by - ay) + 1);
    }
  }

  function draw() {
    const day = isLight(), sky = skyAt(hour);
    const wall = day ? '#e9dff5' : '#3b3460', wallLow = day ? '#d9cbeb' : '#2d2749';
    const wood = day ? '#b9825a' : '#7c5440', woodDark = day ? '#94633f' : '#573a30';
    box(wall, 0, 0, 190, 40);
    box(wallLow, 0, 34, 190, 7);
    box(day ? '#c9a27f' : '#2f2438', 0, 41, 190, 9);
    box(day ? '#b58c69' : '#251c2e', 0, 41, 190, 1);

    // window
    const frameColor = day ? '#ffffff' : '#5d5480';
    box(frameColor, 5, 4, 36, 28);
    sky.bands.forEach((b, i) => box(b, 7, 6 + i * 8, 32, 8));
    if (sky.night) [[10, 9], [16, 13], [21, 7], [13, 18], [35, 18]].forEach(([x, y], i) => {
      if ((frame + i * 5) % 26 > 3) box('#ffffff', x, y);
    });
    box(sky.sun, 28, 8, 6, 6);
    if (sky.night) box(sky.bands[0], 28, 8, 3, 3);
    [[7, 21, 7, 9], [14, 17, 6, 13], [20, 23, 6, 7], [26, 19, 6, 11], [32, 23, 7, 7]].forEach(([x, y, w, h], i) => {
      box(sky.city, x, y, w, h);
      for (let wy = y + 2; wy < y + h - 1; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) {
        if ((wx * 7 + wy * 5 + i) % 4 === 0) box(sky.lit, wx, wy);
      }
    });
    box(frameColor, 22, 6, 1, 24);
    box(day ? '#cbbce0' : '#4a4268', 3, 32, 40, 2);

    // wall monitor: status and traffic
    const healthy = servers.some(v => v.up);
    box(day ? '#3a3550' : '#0f0d18', 106, 1, 76, 13);
    write(healthy ? '200 OK' : '503', healthy ? '#5fd99a' : '#ff5a4f', 109, 5);
    graph.forEach((h, i) => box(h ? '#7fb4ff' : '#ff5a4f', 138 + i + (i >> 1), 11 - h, 1, h + 1));

    // cables and the requests on them
    const wire = day ? '#8a7fa8' : '#6f6599';
    [...IN, ...OUT].forEach(path => cable(path, wire));
    box(day ? '#6f5cf0' : '#8f7fff', FORK[0] - 1, FORK[1] - 1, 3, 3);
    requests.forEach(q => {
      const at = pointAt(q.server < 0 ? IN[0] : (q.stage === 'in' ? IN : OUT)[q.server], q.dist);
      if (at) box(q.server < 0 ? '#ff5a4f' : q.stage === 'in' ? '#ffd166' : '#7fe0ff', at[0] - 1, at[1] - 1, 3, 3);
    });

    // two API servers
    servers.forEach((v, n) => {
      const x = 105 + n * 20;
      box(day ? '#3a3550' : '#0f0d18', x, 19, 16, 25);
      write('API', v.up ? '#ffffff' : '#ff5a4f', x + 3, 21);
      for (let i = 0; i < 4; i++) {
        const y = 28 + i * 4, on = calm || (frame * 3 + i * 7 + n * 4) % 11 > 2;
        box(day ? '#575070' : '#2b2740', x + 2, y, 12, 3);
        box(v.up ? (on ? '#5fd99a' : '#256b49') : '#ff5a4f', x + 3, y + 1, 2, 1);
        box(v.up ? '#7fb4ff' : '#7a2b28', x + 6, y + 1, 1, 1);
      }
    });

    // database, drawn as the usual cylinder
    box('#6f5cf0', 154, 22, 18, 21);
    box('#6f5cf0', 156, 20, 14, 25);
    box('#a99cff', 156, 20, 14, 4);
    box('#a99cff', 154, 21, 18, 2);
    [30, 37].forEach(y => { box('#4c3cc0', 154, y, 18, 1); box('#4c3cc0', 156, y + 1, 14, 1); });
    write('DB', '#ffffff', 160, 25);

    // plant
    box('#d9704f', 179, 39, 7, 5);
    [[178, 35], [180, 33], [182, 32], [184, 34], [186, 36], [181, 36], [183, 36]].forEach(([x, y]) => box('#4fae7b', x, y, 2, 4));

    c.save();
    c.translate(-20, 0);
    // Pranita: she sits still and only blinks
    box('#6f5cf0', 86, 28, 16, 10);
    box(SKIN.H, 86, 26, 3, 6);
    box(SKIN.H, 99, 26, 3, 6);
    box(SKIN.S, 92, 27, 4, 2);
    sprite(HEAD, SKIN, 88, 16);
    if (!calm && frame % 40 < 2) { box(SKIN.S, 90, 22, 1, 2); box(SKIN.S, 97, 22, 1, 2); } // blink
    if (!healthy) { box('#ffd166', 105, 13, 2, 5); box('#ffd166', 105, 19, 2, 2); }

    // desk, laptop, mug, lamp
    box(wood, 68, 36, 48, 2);
    box(woodDark, 68, 38, 48, 1);
    box(woodDark, 71, 39, 2, 7);
    box(woodDark, 111, 39, 2, 7);
    box(day ? '#c9c4d6' : '#8f89a6', 86, 29, 16, 7);
    box('#ffffff', 93, 32, 2, 2);
    box('#ffc9a3', 106, 32, 4, 4);
    box('#ffc9a3', 110, 33, 1, 2);
    if (!calm) box(day ? '#ffffff' : '#6d6688', 107 + (frame >> 2) % 2, 29 - (frame >> 2) % 2, 1, 2); // steam
    box(day ? '#554c74' : '#8f89a6', 72, 35, 7, 1);
    box(day ? '#554c74' : '#8f89a6', 75, 27, 1, 8);
    box('#ff8f70', 72, 23, 7, 2);
    box('#ff8f70', 71, 25, 9, 2);
    if (day) { // the lamp is on in light mode
      box('#fff3b0', 73, 27, 5, 1);
      c.globalAlpha = .35;
      for (let i = 0; i < 8; i++) box('#ffe98a', 72 - i, 28 + i, 7 + i * 2, 1);
      c.globalAlpha = 1;
    }
    c.restore();

    // the bug
    if (bug.flat) box('#ff6f61', Math.round(bug.x), 48, 11, 1);
    else {
      sprite(BUG, BUG_COLORS, Math.round(bug.x), 42, bug.dir < 0);
      sprite([LEGS[bug.wait ? 0 : frame % 2]], BUG_COLORS, Math.round(bug.x), 48, bug.dir < 0);
    }
  }

  /* ---- things you can click ---- */
  const note = document.getElementById('roomNote');
  let noteTimer;
  function tell(text, ms = 2600) {
    note.textContent = text;
    note.classList.add('on');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.remove('on'), ms);
  }

  document.getElementById('lamp').onclick = () => document.getElementById('theme').click();

  [...document.querySelectorAll('.rack')].forEach((button, n) => {
    button.onclick = () => {
      if (!servers[n].up) return;
      servers[n].up = false;
      tell(servers.some(v => v.up) ? 'Server down. Traffic moved to the other one.' : 'Both down! Now it\'s a real outage.');
      draw();
      setTimeout(() => {
        const outage = !servers.some(v => v.up);
        servers[n].up = true;
        if (outage) tell('Recovered. Back to 200 OK.');
        draw();
      }, 6000);
    };
  });

  let fixed = 0;
  try { fixed = Number(localStorage.getItem('bugs')) || 0; } catch (e) { /* private mode */ }
  const score = document.getElementById('score');
  const showScore = () => { score.textContent = fixed ? `You've fixed ${fixed} ${fixed === 1 ? 'bug' : 'bugs'} on this page.` : ''; };
  const lines = ['Fixed!', 'Another one down.', 'It worked on my machine.', 'You should review my PRs.'];
  const bugButton = document.getElementById('bug');
  bugButton.onclick = () => {
    if (bug.flat) return;
    bug.flat = calm ? 0 : 14;
    tell(lines[fixed % lines.length]);
    fixed++;
    try { localStorage.setItem('bugs', fixed); } catch (e) { /* private mode */ }
    showScore();
    draw();
  };
  showScore();
  setTimeout(() => { if (servers.every(v => v.up)) tell('Break a server, or squash the bug.', 6000); }, 2000);

  /* ---- 8 frames a second, only while the room is visible ---- */
  function tick() {
    frame++;
    moveRequests();
    if (bug.flat) {
      if (--bug.flat === 0) { bug.dir = Math.random() < .5 ? 1 : -1; bug.x = bug.dir > 0 ? -12 : 190; }
    } else if (bug.wait) bug.wait--;
    else {
      bug.x += bug.dir * 1.2;
      if (bug.x > 172) bug.dir = -1;
      if (bug.x < 6) bug.dir = 1;
      if (Math.random() < .02) { bug.wait = 10; if (Math.random() < .5) bug.dir = -bug.dir; }
    }
    if (frame % 480 === 0) hour = hourInPune();
    bugButton.style.left = (bug.x - 1) / 190 * 100 + '%';
    draw();
  }

  bugButton.style.left = (bug.x - 1) / 190 * 100 + '%';
  draw();
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  if (!calm) {
    let timer = null;
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      timer = e.isIntersecting ? setInterval(tick, 110) : null;
    }).observe(canvas);
  }
})();
