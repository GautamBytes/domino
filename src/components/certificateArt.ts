import { formatSimClock } from '../domain/engine';
import type { DispatchStory } from '../domain/story';
import type { SimulationResult } from '../domain/types';

export function paintCertificate(
  canvas: HTMLCanvasElement,
  name: string,
  a: SimulationResult,
  b: SimulationResult,
  story: DispatchStory
) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const better = story.winner === 'A' ? a : b;
  const cfg = better.config;
  const navy = '#102843',
    teal = '#006c63',
    gold = '#ffc673',
    cream = '#fffaf0';
  c.setTransform(2, 0, 0, 2, 0, 0);
  const rect = (x: number, y: number, w: number, h: number, color: string, r = 0) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
  };
  const poly = (color: string, ...points: number[]) => {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  const circle = (x: number, y: number, r: number, color: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = navy,
    font = '700',
    align: CanvasTextAlign = 'left'
  ) => {
    const face = font === 'serif' ? 'Georgia, serif' : "'DM Sans Variable', sans-serif";
    do {
      c.font = (font === 'serif' ? 'italic ' : font + ' ') + size + 'px ' + face;
      size--;
    } while (size > 13 && c.measureText(value).width > width);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value, x, y, width);
  };

  rect(0, 0, 900, 600, cream);
  c.save();
  c.beginPath();
  c.rect(0, 0, 900, 204);
  c.clip();
  const sky = c.createLinearGradient(0, 0, 0, 202);
  sky.addColorStop(0, '#092849');
  sky.addColorStop(0.56, '#26617d');
  sky.addColorStop(1, '#f4b889');
  c.fillStyle = sky;
  c.fillRect(0, 0, 900, 204);
  circle(703, 86, 65, '#ffe9b522');
  circle(703, 86, 43, '#fff3c8');
  for (let i = 1; i < 145; i++) {
    const x = (i * 137) % 900,
      y = ((i + 8) * (i + 71)) % 158;
    circle(x, y, i % 5 === 0 ? 1.8 : 0.9, '#fffdf1bd');
  }
  for (const [x, y] of [
    [475, 47],
    [611, 72],
    [766, 37],
    [842, 84],
    [554, 95],
  ]) {
    poly(
      cream,
      x - 5,
      y,
      x - 1,
      y - 1,
      x,
      y - 8,
      x + 1,
      y - 1,
      x + 5,
      y,
      x + 1,
      y + 1,
      x,
      y + 8,
      x - 1,
      y + 1
    );
  }
  for (const [x, y, h] of [
    [320, 158, 40],
    [489, 155, 57],
    [575, 159, 46],
    [770, 150, 74],
    [870, 175, 84],
  ]) {
    poly('#6a97b2', x - h * 1.6, y, x, y - h, x + h * 1.7, y);
    poly('#b5dae5', x, y - h, x + h * 1.7, y, x + h * 0.3, y, x - h * 0.12, y - h * 0.57);
    poly(
      '#e3f7fc',
      x - h * 0.55,
      y - h * 0.66,
      x,
      y - h,
      x + 0.58 * h,
      y - h * 0.66,
      x + 0.24 * h,
      y - h * 0.75,
      x + 0.08 * h,
      y - h * 0.65,
      x - 0.15 * h,
      y - h * 0.79
    );
  }
  poly('#224762', 0, 141, 135, 122, 295, 156, 434, 126, 629, 153, 900, 120, 900, 204, 0, 204);
  poly('#b8d8e4', 0, 171, 218, 145, 389, 165, 570, 141, 900, 169, 900, 204, 0, 204);
  const tree = (x: number, y: number, h: number) => {
    rect(x - 2, y - h * 0.32, 4, h * 0.32, '#67483b');
    for (let i = 0; i < 3; i++) {
      const top = y - h + i * h * 0.22,
        w = h * (0.17 + i * 0.035);
      poly('#0b4946', x, top, x + w, top + h * 0.45, x - w, top + h * 0.45);
      poly('#147469', x, top, x, top + h * 0.45, x - w, top + h * 0.45);
      poly('#eefbff', x, top, x + w * 0.7, top + h * 0.31, x, top + h * 0.22, x - w * 0.69, top + h * 0.31);
    }
  };
  for (let i = 11; i < 29; i++) tree(i * 33, 174 - (i % 3) * 6, 23 + ((i * 7) % 27));
  // Snow-covered dispatch hall and lit roller doors.
  rect(727, 45, 14, 67, '#c86b49');
  rect(724, 42, 20, 6, cream);
  rect(602, 112, 170, 60, '#9b4537');
  for (let i = 0; i < 4; i++) {
    rect(608 + i * 39, 119, 31, 45, navy);
    rect(610 + i * 39, 122, 27, 41, '#ffd087');
    for (let j = 1; j < 4; j++) rect(609 + i * 39, 120 + j * 10, 29, 2, '#a35a41');
  }
  poly('#d7ecf2', 543, 113, 596, 69, 740, 69, 782, 113);
  poly('#ee8157', 548, 113, 597, 74, 649, 113, 649, 172, 548, 172);
  poly(cream, 536, 112, 597, 61, 746, 61, 786, 106, 781, 111, 741, 71, 598, 71, 546, 114);
  poly(cream, 593, 70, 601, 66, 658, 112, 646, 112);
  circle(598, 99, 10, navy);
  circle(598, 99, 7, gold);
  rect(560, 118, 77, 54, navy);
  rect(566, 123, 65, 49, '#ffe0a0');
  for (let i = 0; i < 3; i++) rect(566, 123 + 8 * i, 65, 2, '#c8835a');
  for (let i = 0; i < 24; i++) circle(548 + 10 * i, 114, 1.8, i % 2 ? gold : cream);
  poly('#e1f2f6', 0, 178, 250, 166, 550, 176, 760, 164, 900, 179, 900, 204, 0, 204);
  tree(534, 183, 91);
  tree(496, 185, 60);
  tree(813, 182, 110);
  tree(855, 185, 83);

  rect(565, 169, 68, 12, '#b1c9d8', 6);
  for (let i = 0; i < 4; i++) {
    const x = 572 + 14 * i,
      y = 158 - (i % 2) * 5;
    rect(x, y, 13, 13, i % 2 ? '#d55243' : teal);
    rect(x + 5, y, 3, 13, gold);
    rect(x, y + 4, 13, 2, gold);
  }
  rect(656, 144, 91, 37, teal, 4);
  poly('#ff7950', 745, 150, 767, 150, 779, 166, 779, 181, 745, 181);
  poly(navy, 750, 154, 764, 154, 773, 166, 750, 166);
  rect(654, 176, 128, 5, navy);
  for (const x of [677, 738, 762]) {
    circle(x, 181, 8, navy);
    circle(x, 181, 3, '#a3cadd');
  }
  text('DOMINO', 701, 168, 13, 70, cream, '900', 'center');
  const shade = c.createLinearGradient(0, 0, 490, 0);
  shade.addColorStop(0, '#0f2949ed');
  shade.addColorStop(0.6, '#0f2949c4');
  shade.addColorStop(1, '#0f294900');
  c.fillStyle = shade;
  c.fillRect(0, 0, 490, 204);
  poly(cream, 0, 180, 92, 200, 329, 176, 560, 198, 900, 186, 900, 205, 0, 205);
  c.restore();

  rect(43, 34, 23, 30, '#99f0d2', 5);
  circle(50, 43, 2.5, teal);
  circle(59, 55, 2.5, teal);
  text('DOMINO', 76, 57, 24, 156, cream, '900');
  text('OPERATIONS   /   FLIGHT SIMULATOR', 44, 84, 12, 362, '#bde2f3');
  text('Shift recovery', 43, 133, 45, 433, cream, '800');
  text('S I M U L A T I O N    C E R T I F I C A T E', 47, 157, 11, 390, cream);
  text('PRESENTED TO', 48, 245, 12, 180, teal, '800');
  text(name.trim() || 'Shift operator', 45, 302, 52, 620, navy, 'serif');
  rect(48, 320, 585, 1, '#cfbe99');
  text(cfg.layout.name, 48, 351, 22, 591);
  const description = cfg.interventions.at(-1)?.label || cfg.name;
  text('Branch ' + story.winner + '  /  ' + description, 48, 377, 16, 610, '#476075', '600');

  c.save();
  c.translate(761, 290);
  c.rotate(0.105);
  const edge: number[] = [];
  for (let i = 0; i < 64; i++) {
    const r = i % 2 ? 77 : 83;
    edge.push(Math.sin((i * Math.PI) / 32) * r, Math.cos((i * Math.PI) / 32) * r);
  }
  poly('#db9a47', ...edge);
  circle(0, 0, 73, cream);
  circle(0, 0, 69, teal);
  circle(0, 0, 63, '#dfb569');
  circle(0, 0, 61, teal);
  text('◆   ✦   ◆', 0, -32, 13, 80, gold, '700', 'center');
  text('+' + story.delta, 0, 11, 43, 101, cream, '900', 'center');
  text('ON TIME', 0, 35, 13, 92, cream, '800', 'center');
  c.restore();
  rect(46, 401, 808, 94, '#e4efe9', 12);
  for (const [i, label, value] of [
    [0, 'BRANCH A ON TIME', a.summary.shippedOnTime + ' / ' + a.summary.totalOrders],
    [1, 'BRANCH B ON TIME', b.summary.shippedOnTime + ' / ' + b.summary.totalOrders],
    [2, 'ORDER RECOVERED', story.early.order.id],
  ] as const) {
    const x = 72 + i * 270;
    if (i) rect(x - 26, 417, 1, 62, '#adc9c1');
    text(label, x, 433, 12, 215, teal, '800');
    text(value, x, 472, 28, 216);
  }
  text(
    story.early.order.itemName +
      ' made the ' +
      formatSimClock(cfg.startClockMin, better.summary.effectiveCutoffSec).slice(0, 5) +
      ' dispatch in branch ' +
      story.winner +
      '.',
    48,
    530,
    17,
    792
  );
  text('SIMULATED RESULT     /     SEED ' + cfg.seed, 48, 561, 12, 392, '#456177');
  text('For play and learning only', 852, 561, 13, 372, '#456177', '600', 'right');
  c.strokeStyle = '#d3aa64';
  c.lineWidth = 1;
  c.strokeRect(13, 13, 874, 574);
}
