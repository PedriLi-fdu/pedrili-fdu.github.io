const masthead = document.querySelector('.masthead');
const stadium = document.querySelector('.hero-art');
const navigation = Array.from(masthead.querySelectorAll('nav a'), link => {
  const section = document.querySelector(link.hash);
  return { link, section, photo: section.querySelector('.backdrop') };
});
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stacked = matchMedia('(max-width: 740px) and (orientation: portrait), (max-width: 540px)');
const sideways = matchMedia('(orientation: landscape) and (max-height: 560px) and (pointer: coarse)');
let frame = 0;
let slide;

function movePhoto(photo, y, zoom) {
  photo.style.transform = y || zoom ? `translate3d(0, ${y}px, 0) scale(${1 + zoom})` : '';
}

// The photo moves more slowly than its heading. At each anchor the original crop is exact.
function updateView() {
  frame = 0;
  const mobile = !reduceMotion.matches && (stacked.matches || sideways.matches);
  const height = window.innerHeight;
  const navHeight = mobile ? masthead.offsetHeight : 0;
  const tops = navigation.map(({ section }) => section.getBoundingClientRect().top);
  const scroll = Math.max(0, window.scrollY);
  const travel = mobile ? Math.min(scroll, height) : 0;
  movePhoto(stadium, travel * .35, .14 * travel / height);

  let active;
  navigation.forEach((item, i) => {
    const top = tops[i];
    if (top <= height * .45) active = item;
    if (mobile && stacked.matches && Math.abs(top) < height) {
      // Pin the top edge under the navbar, then let the photo recede behind the text.
      const enter = Math.max(0, top);
      const exit = Math.max(0, -top);
      const y = -Math.min(enter, navHeight) - .18 * Math.max(0, enter - navHeight) + .38 * exit;
      movePhoto(item.photo, y, (.18 * enter + .11 * exit) / height);
    } else {
      item.photo.style.transform = '';
    }
  });
  masthead.classList.toggle('scrolled', scroll > 24);
  for (const { link } of navigation) {
    if (link === active?.link) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  if (!mobile && slide) {
    slide.cancel();
    slide = null;
  }
}

function scheduleView() {
  if (!frame) frame = requestAnimationFrame(updateView);
}
window.addEventListener('scroll', scheduleView, { passive: true });
window.addEventListener('resize', scheduleView);
window.addEventListener('pageshow', scheduleView);
reduceMotion.addListener(scheduleView);
updateView();

// Keep native scrolling. Only deliberate section jumps slide sideways.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || reduceMotion.matches ||
      event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const destination = document.querySelector(link.hash);
  const distance = destination?.getBoundingClientRect().top;
  if (!destination || Math.abs(distance) < 2) return;
  const root = document.documentElement;
  const direction = Math.sign(distance);
  function jump() {
    root.style.scrollBehavior = 'auto';
    location.hash = link.hash;
    destination.scrollIntoView();
    root.style.removeProperty('scroll-behavior');
    updateView();
  }
  if (document.startViewTransition) {
    event.preventDefault();
    root.style.setProperty('--direction', direction);
    document.startViewTransition(jump);
  } else if (stacked.matches || sideways.matches) {
    // Animate the inner photo independently of its scroll-driven wrapper on older phones.
    const image = destination.querySelector('.backdrop img, .hero-art image');
    if (!image?.animate) return;
    event.preventDefault();
    slide?.cancel();
    jump();
    slide = image.animate([
      { transform: `translateX(${direction * 6}%) scale(1.14)` },
      { transform: 'translateX(0%) scale(1)' },
    ], { duration: 500, easing: 'cubic-bezier(.22, .7, .24, 1)' });
  }
});

// Three oriented (1,−1) curves on a torus, so each pair links once.
// In each thin solid torus use longitude s and offsets u,v in (r,z).
// A smooth bump(u,v) * ∂s / r is solenoidal since the volume form is r ds du dv.
function setupFlow() {
  const canvas = document.querySelector('#diagram');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const slider = document.querySelector('#flow-time');
  const play = document.querySelector('#flow-toggle');
  const tau = 2 * Math.PI;
  const count = 168;
  const palette = [
    ['#244787', '#629bf6', '#cceaff'],
    ['#962c50', '#f26282', '#ffd1d1'],
    ['#a3612e', '#ffbb60', '#fff3c6'],
  ];
  const lines = palette.map((colors, k) =>
    Array.from({ length: count }, (_, i) => {
      const s = i * tau / count;
      const angle = k * tau / 3 - s;
      const r = 1.25 + .72 * Math.cos(angle);
      return { x: r * Math.cos(s), y: r * Math.sin(s), z: .72 * Math.sin(angle), colors };
    }));
  const segments = lines.flatMap((line, k) => line.map((start, i) =>
    ({ start, end: line[(i + 1) % count], phase: i / count + k / 3 })));

  let time = 0;
  let width, height;
  function draw() {
    if (!width || !height) return;
    const phase = time * tau;
    const a = .31 * Math.sin(phase);
    const b = .25 * Math.sin(phase * 2);
    const c = .28 * Math.sin(phase * 2 + .5);
    const yaw = 5 * Math.PI / 12 - .45 * Math.sin(phase);
    const pitch = .08 - .1 * Math.cos(phase);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const line of lines) {
      for (const p of line) {
        // The same three invertible unit-Jacobian shears advect every tube.
        // Pushing the field forward by this flow Φ solves ∂t B = curl(u × B)
        // with u = ∂t Φ ∘ Φ⁻¹. Only the core streamlines are rendered.
        const x = p.x + a * Math.sin(1.55 * p.y + .6 * p.z);
        const y = p.y + b * Math.sin(1.55 * p.z - .8 * x);
        const z = p.z + c * Math.sin(1.35 * x + .5 * y);
        const back = sa * x + ca * y;
        p.u = 1.43 * (ca * x - sa * y);
        p.v = sp * z - cp * back;
        p.depth = sp * back + cp * z;
        left = Math.min(left, p.u);
        right = Math.max(right, p.u);
        bottom = Math.min(bottom, p.v);
        top = Math.max(top, p.v);
      }
    }
    const scale = Math.min(width / (right - left + .58), height / (top - bottom + .55));
    const radius = scale * .102;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate((width - (left + right) * scale) / 2, (height - (top + bottom) * scale) / 2);
    for (const s of segments) s.depth = s.start.depth + s.end.depth;
    segments.sort((a, b) => a.depth - b.depth);
    ctx.lineCap = 'round';
    ctx.lineWidth = radius * 2;
    for (const { start, end, phase: offset } of segments) {
      const x = start.u * scale, y = start.v * scale;
      const dx = (end.u - start.u) * scale, dy = (end.v - start.v) * scale;
      const unit = radius / Math.max(Math.hypot(dx, dy), .001);
      const nx = -dy * unit, ny = dx * unit;
      const highlight = .5 - .21 * (ny + .45 * nx) / radius;
      const shade = ctx.createLinearGradient(x - nx, y - ny, x + nx, y + ny);
      const colors = start.colors;
      // A travelling highlight shows the common positive orientation.
      const trail = (time * 3 - offset + 3) % 1;
      const glint = Math.max(0, 1 - trail * 10) ** 2;
      shade.addColorStop(0, colors[0]);
      shade.addColorStop(highlight * .64, glint > .45 ? colors[2] : colors[1]);
      shade.addColorStop(highlight, glint > .45 ? '#fff' : colors[2]);
      shade.addColorStop(highlight + (1 - highlight) * (.34 + glint * .29), glint > .15 ? colors[2] : colors[1]);
      shade.addColorStop(1, colors[0]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.strokeStyle = shade;
      ctx.stroke();
    }
    ctx.restore();
  }

  let running = !reduceMotion.matches;
  let visible = false;
  let tick = 0;
  let last = 0;
  function advance(now) {
    if (last) time = (time + Math.min(now - last, 80) / 14000) % 1;
    last = now;
    slider.value = Math.round(time * 1000);
    draw();
    tick = requestAnimationFrame(advance);
  }
  function sync() {
    play.classList.toggle('playing', running);
    play.setAttribute('aria-label', running ? 'Pause flow' : 'Play flow');
    cancelAnimationFrame(tick);
    last = 0;
    if (running && visible && !document.hidden) tick = requestAnimationFrame(advance);
  }
  function pause() {
    running = false;
    sync();
  }
  play.addEventListener('click', () => {
    running = !running;
    sync();
  });
  slider.addEventListener('pointerdown', pause);
  slider.addEventListener('input', () => {
    pause();
    time = slider.valueAsNumber / 1000;
    draw();
  });
  reduceMotion.addListener(() => { if (reduceMotion.matches) pause(); });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  new ResizeObserver(() => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    draw();
  }).observe(canvas);
  sync();
}
setupFlow();

// Figure 1 of arXiv:2612.06985. Zero marks a cell left blank in the paper.
const clues = [
  '000007000', '810500004', '000000905',
  '000020740', '006004009', '008003200',
  '067040000', '481000000', '000750080',
];
const solution = [
  '925467813', '813592674', '674381925',
  '139625748', '256874139', '748913256',
  '567148392', '481239567', '392756481',
];
const board = document.querySelector('#sudoku');
const solve = document.querySelector('#solve');
for (const [row, line] of clues.entries()) {
  for (const [column, value] of [...line].entries()) {
    const cell = document.createElement('span');
    cell.className = value === '0' ? 'answer' : 'clue';
    cell.textContent = value === '0' ? solution[row][column] : value;
    if (value === '0') cell.style.setProperty('--delay', (row + column) * 12 + 'ms');
    board.append(cell);
  }
}
function describeBoard(rows) {
  const description = rows.map(row => [...row].join(' ').replaceAll('0', 'blank')).join('. ');
  board.setAttribute('aria-label', 'Sudoku, row by row. ' + description);
}
describeBoard(clues);
solve.addEventListener('click', () => {
  const solved = board.classList.toggle('solved');
  solve.setAttribute('aria-expanded', String(solved));
  solve.textContent = solved ? 'Hide solution' : 'Show solution';
  describeBoard(solved ? solution : clues);
});

function setupChoices(group, render) {
  const buttons = document.querySelectorAll(group + ' button');
  function select(button, index) {
    for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
    render(index, button.textContent);
  }
  buttons.forEach((button, index) => button.addEventListener('click', () => select(button, index)));
  select(buttons[0], 0);
}

// C_48 □ K_8. Vertices (i,j) share a clique for fixed i; consecutive
// cliques are joined by j-to-j edges. Thus d = 7 + 2 and λmin = −1 − 2.
// A clique crossing two layers has at most two vertices, so ω = 8.
function setupClique() {
  const canvas = document.querySelector('#clique-graph');
  const context = canvas.getContext('2d');
  const button = document.querySelector('#show-clique');
  const result = document.querySelector('#clique-result');
  const overview = canvas.getAttribute('aria-label');
  const layers = 48;
  const order = 8;
  const selected = 20;
  const turn = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(t, start, end) {
    const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return x * x * (3 - 2 * x);
  }

  let width, height, groups;
  let progress = 0;
  let target = 0;
  let animation = 0;
  let lastTime;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    // Half a step separates the two strands where the figure eight crosses.
    groups = Array.from({ length: layers }, (_, i) => {
      const a = turn * (i + .5) / layers;
      const x = width * (.5 + .395 * Math.cos(a));
      const y = height * (.5 + .333 * Math.sin(2 * a));
      const points = Array.from({ length: order }, (_, j) => {
        const angle = j * turn / order;
        return [x + .0665 * width * Math.cos(angle), y + .115 * height * Math.sin(angle)];
      });
      return { x, y, points };
    });
    draw();
  }

  function edge(a, b) {
    context.moveTo(...a);
    context.lineTo(...b);
  }

  function complete(points) {
    context.beginPath();
    for (let i = 0; i < order; i++) {
      for (let j = 0; j < i; j++) edge(points[i], points[j]);
    }
    context.stroke();
  }

  function vertices(points, radius) {
    context.beginPath();
    for (const [x, y] of points) {
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, turn);
    }
    context.fill();
  }

  function draw() {
    const t = progress;
    const red = smooth(t, 0, .11);
    const zoom = smooth(t, .18, .69);
    const pop = zoom - smooth(t, .69, .88);
    const stretch = Math.sin(Math.PI * zoom);
    const source = groups[selected];
    const x = mix(source.x, width * .255, zoom);
    const y = mix(source.y, height * .45, zoom) + 4 * pop;
    const radius = Math.min(.202 * width, .322 * height);
    const rx = mix(.0665 * width, radius, zoom) * (1 + .055 * pop - .13 * stretch);
    const ry = mix(.115 * height, radius, zoom) * (1 + .075 * pop + .26 * stretch);
    const angle = -Math.PI / 8 * zoom - .08 * stretch;
    const focus = source.points.map((_, j) => {
      const a = angle + j * turn / order;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
    });

    // Move the camera around the chosen clique. Its 16 external edges stay attached.
    const scale = 1 + 1.55 * zoom;
    const points = groups.map((group, i) => i === selected ? focus :
      group.points.map(([u, v]) => [x + (u - source.x) * scale, y + (v - source.y) * scale]));
    context.clearRect(0, 0, width, height);
    context.lineCap = 'round';
    context.strokeStyle = '#9cd2ff';
    context.fillStyle = '#d6efff';
    context.lineWidth = .55;
    const fade = 1 - .37 * red - .56 * zoom;
    context.globalAlpha = .54 * fade;
    for (let i = 0; i < layers; i++) {
      if (i !== selected) complete(points[i]);
      context.beginPath();
      const next = points[(i + 1) % layers];
      points[i].forEach((p, j) => edge(p, next[j]));
      context.stroke();
    }
    context.globalAlpha = fade;
    points.forEach((group, i) => { if (i !== selected) vertices(group, 1.18); });

    // First mark all 28 edges red, then emphasize the four unit matching edges.
    context.globalAlpha = .54 + .4 * red - .25 * zoom;
    context.strokeStyle = t ? '#ff475e' : '#9cd2ff';
    context.lineWidth = .55 + .83 * red;
    complete(focus);
    if (t > .61) {
      context.globalAlpha = smooth(t, .61, .82);
      context.strokeStyle = '#ff9c9c';
      context.lineWidth = 3.4;
      context.beginPath();
      for (let j = 0; j < order; j += 2) edge(focus[j], focus[j + 1]);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = t ? '#ff5066' : '#d6efff';
    vertices(focus, 1.18 + 1.15 * red + 2.8 * zoom);
    if (t) {
      context.strokeStyle = '#ffd3d7';
      context.lineWidth = .95 * red;
      context.stroke();
    }

    // Eq. (27): E = 4, T₂ = C(4,2) = 6, hence 2E²/(E²−2T₂) = 8.
    const reveal = smooth(t, .72, 1);
    result.hidden = !reveal;
    result.style.opacity = reveal;
    result.style.transform = 'translateY(' + (1 - reveal) * 6 + 'px)';
  }

  function step(now) {
    const elapsed = Math.max(0, now - lastTime);
    lastTime = now;
    progress = target ? Math.min(1, progress + elapsed / 1100) : Math.max(0, progress - elapsed / 540);
    if (reduceMotion.matches) progress = target;
    draw();
    animation = progress === target ? 0 : requestAnimationFrame(step);
  }

  button.addEventListener('click', () => {
    target = 1 - target;
    button.setAttribute('aria-expanded', String(Boolean(target)));
    button.textContent = target ? 'reset' : 'show';
    canvas.setAttribute('aria-label', target
      ? 'A maximum clique of eight vertices in red. Four bright matching edges have weight one, all other edges have weight zero. The helicity lower bound is eight.'
      : overview);
    cancelAnimationFrame(animation);
    lastTime = performance.now();
    step(lastTime);
  });
  new ResizeObserver(resize).observe(canvas);
  resize();
}
setupClique();

const strands = document.querySelector('.strands');
const steps = document.querySelector('.steps');
const colors = ['#92bdff', '#ff819a', '#ffd793', '#6ed7cb'];

function addDiagramText(parent, value, x, y, color) {
  const label = document.createElementNS(parent.namespaceURI, 'text');
  label.setAttribute('x', x);
  label.setAttribute('y', y);
  label.setAttribute('fill', color);
  label.textContent = value;
  parent.append(label);
  return label;
}

// Example 2.19 of arXiv:2605.26009. Track each strand by identity, not by lane.
function setupBraid() {
  const words = Array.from(document.querySelectorAll('.words button'), b => b.textContent);
  const level = lane => 52 + 46 * lane;
  const routes = words.map(word => {
    const order = [0, 1, 2, 3];
    const lanes = order.map(i => [i]);
    for (const digit of word) {
      const i = Number(digit) - 1;
      [order[i], order[i + 1]] = [order[i + 1], order[i]];
      order.forEach((strand, lane) => lanes[strand].push(lane));
    }
    return lanes;
  });
  // Keep the same stacking order through the projected triple crossing.
  const wires = colors.map((color, i) => {
    const wire = document.createElementNS(strands.namespaceURI, 'path');
    wire.setAttribute('stroke', color);
    strands.append(wire);
    addDiagramText(strands, i + 1, 14, level(i), color);
    addDiagramText(strands, i + 1, 426, level(routes[0][i].at(-1)), color);
    return wire;
  });
  const labels = [...words[0]].map((digit, i) =>
    addDiagramText(steps, digit, 70 + 60 * i, 28, i < 3 ? '#ff96a7' : '#c9d8f5'));

  let progress = 0;
  let target = 0;
  let lastTime = 0;
  let frame = 0;
  function draw() {
    const t = progress * progress * (3 - 2 * progress);
    wires.forEach((wire, i) => {
      if (i === 3 && wire.hasAttribute('d')) return;
      const heights = routes[0][i].map((lane, j) =>
        level(lane + t * (routes[1][i][j] - lane)));
      // Round the two moving joins so crossings glide across lane boundaries.
      const slope = i < 3 ? (1 - i) * 46 * t * (1 - t) : 0;
      const tangent = [0, slope, slope, 0, 0, 0, 0];
      let path = `M32 ${heights[0]} H40`;
      for (let j = 1; j < heights.length; j++) {
        const x = 40 + 60 * j;
        path += ` C${x - 30} ${heights[j - 1] + tangent[j - 1]} ${x - 30} ${heights[j] - tangent[j]} ${x} ${heights[j]}`;
      }
      wire.setAttribute('d', path + ' H408');
    });
    for (let i = 0; i < 3; i++) {
      labels[i].textContent = words[t < .5 ? 0 : 1][i];
      labels[i].setAttribute('opacity', Math.abs(1 - 2 * t));
    }
  }
  function advance(now) {
    const dt = Math.max(0, now - lastTime) / 1050;
    lastTime = now;
    progress = reduceMotion.matches ? target :
      target ? Math.min(1, progress + dt) : Math.max(0, progress - dt);
    draw();
    frame = progress === target ? 0 : requestAnimationFrame(advance);
  }
  draw();
  setupChoices('.words', index => {
    if (index === target) return;
    target = index;
    cancelAnimationFrame(frame);
    lastTime = performance.now();
    advance(lastTime);
  });
}
setupBraid();
