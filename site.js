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

const pairs = document.querySelectorAll('.pairs path');
setupChoices('.terms', index => {
  pairs.forEach((pair, position) => pair.classList.toggle('selected', index === position));
});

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
