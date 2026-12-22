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

const canvas = document.querySelector('#diagram');
const angle = document.querySelector('#angle');
const context = canvas.getContext('2d');

if (context) {
  const count = 240;
  const circles = [
    { offset: -0.5, vertical: false, colors: ['#3156ad', '#719ded', '#d0e9ff'] },
    { offset: 0.5, vertical: true, colors: ['#972845', '#ef597b', '#ffc1c6'] },
  ];
  function drawLink() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.scale(ratio, ratio);

    const turn = angle.valueAsNumber * Math.PI / 180 - 0.42;
    const yawCos = Math.cos(turn);
    const yawSin = Math.sin(turn);
    const pitchCos = Math.cos(0.72);
    const pitchSin = Math.sin(0.72);
    const size = Math.min(width / 3.7, height / 2.7);
    const segments = [];

    for (const { offset, vertical, colors } of circles) {
      const points = Array.from({ length: count }, (_, index) => {
        const t = index * 2 * Math.PI / count;
        const x = offset + Math.cos(t);
        const y = vertical ? 0 : Math.sin(t);
        const z = vertical ? Math.sin(t) : 0;
        const depth = z * yawCos - x * yawSin;
        return {
          x: width / 2 + (x * yawCos + z * yawSin) * size,
          y: height / 2 - (y * pitchCos - depth * pitchSin) * size,
          depth: y * pitchSin + depth * pitchCos,
        };
      });
      for (const [index, start] of points.entries()) {
        const end = points[(index + 1) % count];
        segments.push({ start, end, colors, depth: (start.depth + end.depth) / 2 });
      }
    }

    segments.sort((a, b) => a.depth - b.depth);
    context.lineCap = 'round';
    const radius = size * .12;
    for (const { start, end, colors } of segments) {
      // Shade across the tube, perpendicular to each projected segment.
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const scale = radius / Math.max(Math.hypot(dx, dy), .001);
      const nx = -dy * scale;
      const ny = dx * scale;
      const highlight = .5 - .23 * (ny + .45 * nx) / radius;
      const paint = context.createLinearGradient(start.x - nx, start.y - ny, start.x + nx, start.y + ny);
      paint.addColorStop(0, colors[0]);
      paint.addColorStop(highlight * .65, colors[1]);
      paint.addColorStop(highlight, colors[2]);
      paint.addColorStop(highlight + .17, colors[1]);
      paint.addColorStop(1, colors[0]);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      context.strokeStyle = paint;
      context.lineWidth = radius * 2;
      context.stroke();
    }
  }

  angle.addEventListener('input', drawLink);
  new ResizeObserver(drawLink).observe(canvas);
  drawLink();
}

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

  // Brief radial strokes follow the zoom, disappearing before the numbers arrive.
  function streaks(x, y, radius, t) {
    context.globalAlpha = .65 * Math.sin(Math.PI * t);
    context.fillStyle = '#c5e6ff';
    for (let i = 0; i < 24; i++) {
      const a = i * turn / 24;
      const r = radius + 8 + (i * 7 % 13) + 14 * t;
      const end = r + (i % 3 === 0 ? 64 : 32) * (1 - t);
      context.beginPath();
      context.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
      context.lineTo(x + end * Math.cos(a - .009), y + end * Math.sin(a - .009));
      context.lineTo(x + end * Math.cos(a + .009), y + end * Math.sin(a + .009));
      context.fill();
    }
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
    if (zoom > 0 && zoom < 1) streaks(x, y, Math.max(rx, ry), zoom);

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
}

// Example 2.19 of arXiv:2605.26009. Each digit swaps two adjacent positions.
setupChoices('.words', (_, word) => {
  strands.replaceChildren();
  steps.replaceChildren();
  const order = [0, 1, 2, 3];
  const level = position => 52 + 46 * position;
  const paths = order.map(position => 'M32 ' + level(position) + ' H40');
  for (const [step, digit] of [...word].entries()) {
    const i = Number(digit) - 1;
    const x = 40 + step * 60;
    const before = order.slice();
    [order[i], order[i + 1]] = [order[i + 1], order[i]];
    order.forEach((strand, position) => {
      const start = level(before.indexOf(strand));
      const end = level(position);
      paths[strand] += ` C${x + 30} ${start} ${x + 30} ${end} ${x + 60} ${end}`;
    });
    addDiagramText(steps, digit, x + 30, 28, step < 3 ? '#ff96a7' : '#c9d8f5');
  }
  paths.forEach((path, strand) => {
    const wire = document.createElementNS(strands.namespaceURI, 'path');
    wire.setAttribute('d', path + ' H408');
    wire.setAttribute('stroke', colors[strand]);
    strands.append(wire);
    addDiagramText(strands, strand + 1, 14, level(strand), colors[strand]);
    addDiagramText(strands, strand + 1, 426, level(order.indexOf(strand)), colors[strand]);
  });
});
