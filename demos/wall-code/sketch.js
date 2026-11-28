// =====================================================================
// Ring encoder: writes a message as concentric rings grown around a seed.
// Each ring is one bot walking the outer edge of everything built so far.
// Every NEW cell the bot visits stores one bit: filled = 1, empty = 0.
// =====================================================================

// ---------- Settings ----------
let MESSAGE = "Hello! This message is stored as rings of filled and empty cells.";
const START_SIZE = 19;  
const PAD = 2;              
const STEPS_PER_FRAME = 8;  
const SHOW_PATH = true;     
const DENSE = true;

// ---------- Grids (all indexed [x][y]) ----------
let data, occ, pend;
let cols, rows, cellSize;

let bits;
let hexStr = "";      
let bitDigit = [];    
const PANEL = 140;   
let bitIndex = 0;
let layer = 1;
let bot = null;
let seed;
let done = false;     

// Live decoder state
let decoding = false; 
let decGen = null;    
let decWalker = null; 
let decBits = [];     
let decDigits = [];   
let decText = "";
let decodeButton;

const dX = [1, 0, -1, 0]; // 0: East, 1: South, 2: West, 3: North
const dY = [0, 1, 0, -1];

// ---------- Encoding: text -> bits ----------
function messageToBits(str) {
  const bytes = new TextEncoder().encode(str);
  const out = [];
  hexStr = "";
  bitDigit = [];
  for (const b of bytes) {
    for (const digit of [b >> 4, b & 15]) {
      const d = hexStr.length;
      hexStr += digit.toString(16);
      out.push(1);
      bitDigit.push(d);
      for (let i = 0; i < digit; i++) {
        out.push(0);
        bitDigit.push(d);
      }
    }
  }
  out.push(1); // terminator
  bitDigit.push(-1);
  return out;
}

function bitsToMessage(bitList) {
  // strip terminator
  const b = bitList.slice();
  while (b.length && b[b.length - 1] === 0) {
    b.pop();
  }
  b.pop();

  const digits = [];
  for (let i = 0; i < b.length; i++) {
    if (b[i] === 1) digits.push(0);
    else digits[digits.length - 1]++;
  }
  const bytes = new Uint8Array(digits.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = digits[2 * i] * 16 + digits[2 * i + 1];
  }
  return new TextDecoder().decode(bytes);
}

// ---------- Grid helpers ----------
function makeGrid(c, r, def = 0) {
  const g = [];
  for (let x = 0; x < c; x++) {
    g.push(new Array(r).fill(def));
  }
  return g;
}

function growGrid(g, pad) {
  const ng = makeGrid(g.length + pad * 2, g[0].length + pad * 2, 0);
  for (let x = 0; x < g.length; x++) {
    for (let y = 0; y < g[0].length; y++) {
      ng[x + pad][y + pad] = g[x][y];
    }
  }
  return ng;
}

function expandAll() {
  data = growGrid(data, PAD);
  occ = growGrid(occ, PAD);
  pend = growGrid(pend, PAD);
  cols = data.length;
  rows = data[0].length;
  seed.x += PAD;
  seed.y += PAD;
  if (bot) {
    bot.x += PAD; bot.y += PAD;
    bot.startX += PAD; bot.startY += PAD;
  }
  cellSize = width / cols;
}

function nearEdge(x, y) {
  return x <= 1 || y <= 1 || x >= cols - 2 || y >= rows - 2;
}


function findStart(o) {
  for (let y = o[0].length - 1; y >= 0; y--) {
    for (let x = o.length - 1; x >= 0; x--) {
      if (o[x][y] > 0) return { x: x + 1, y: y };
    }
  }
  return null;
}

function findStartBelow(o, lyr) {
  for (let y = o[0].length - 1; y >= 0; y--) {
    for (let x = o.length - 1; x >= 0; x--) {
      if (o[x][y] > 0 && o[x][y] < lyr) return { x: x + 1, y: y };
    }
  }
  return null;
}

function wallStep(w, o, lyr) {
  const solid = (cx, cy) =>
    cx >= 0 && cy >= 0 && cx < o.length && cy < o[0].length && o[cx][cy] > 0 && o[cx][cy] < lyr;
  for (const turn of [3, 0, 1, 2]) {
    const d = (w.dir + turn) % 4;
    const nx = w.x + dX[d], ny = w.y + dY[d];
    if (!solid(nx, ny)) {
      w.dir = d; w.x = nx; w.y = ny;
      return;
    }
  }
}

function commitRing(lyr) {
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (pend[x][y] === lyr) occ[x][y] = lyr;
    }
  }
}

// ---------- Bot ----------
class Bot {
  constructor(x, y, lyr) {
    this.x = x; this.y = y;
    this.startX = x; this.startY = y;
    this.dir = 3; // North
    this.layer = lyr;
    this.finished = false;
  }

  step() {
    if (nearEdge(this.x, this.y)) expandAll();

    if (pend[this.x][this.y] !== this.layer) {
      if (bitIndex >= bits.length) { this.finished = true; return; }
      pend[this.x][this.y] = this.layer;
      if (bits[bitIndex] === 1) data[this.x][this.y] = this.layer;
      bitIndex++;
    }

    wallStep(this, DENSE ? data : occ, this.layer);

    if (this.x === this.startX && this.y === this.startY) {
      commitRing(this.layer);
      this.finished = true;
    }
  }
}

function spawnBot() {
  const walls = DENSE ? data : occ;
  let s = findStart(walls);
  if (nearEdge(s.x, s.y)) { expandAll(); s = findStart(DENSE ? data : occ); }
  layer++;
  bot = new Bot(s.x, s.y, layer);
}

// ---------- Decoder ----------
function makeDecoder(dataGrid, seedX, seedY) {
  const c = dataGrid.length, r = dataGrid[0].length;
  const o = DENSE ? dataGrid : makeGrid(c, r, 0);
  if (!DENSE) o[seedX][seedY] = 1;

  let total = -1; 
  for (let x = 0; x < c; x++) {
    for (let y = 0; y < r; y++) {
      if (dataGrid[x][y] > 0) total++;
    }
  }
  return { dataGrid, o, p: makeGrid(c, r, 0), total, read: 0, lyr: 1, w: null, s: null };
}

function decoderNext(d) {
  while (d.read < d.total) {
    // Start a new ring
    if (!d.w) {
      d.lyr++;
      d.s = DENSE ? findStartBelow(d.o, d.lyr) : findStart(d.o);
      d.w = { x: d.s.x, y: d.s.y, dir: 3 };
    }
    const w = d.w;


    let result = null;
    if (d.p[w.x][w.y] !== d.lyr) {
      d.p[w.x][w.y] = d.lyr;
      const v = d.dataGrid[w.x][w.y];
      const bit = DENSE ? (v === d.lyr ? 1 : 0) : (v > 0 ? 1 : 0);
      d.read += bit;
      result = { x: w.x, y: w.y, bit: bit };
    }

    if (d.read < d.total) {
      wallStep(w, d.o, d.lyr);
      if (w.x === d.s.x && w.y === d.s.y) {
        // Ring closed
        if (!DENSE) {
          for (let x = 0; x < d.o.length; x++) {
            for (let y = 0; y < d.o[0].length; y++) {
              if (d.p[x][y] === d.lyr) d.o[x][y] = d.lyr;
            }
          }
        }
        d.w = null;
      }
    }

    if (result) return result;
  }
  return null;
}

// Decodes the whole grid at once
function decode(dataGrid, seedX, seedY) {
  const d = makeDecoder(dataGrid, seedX, seedY);
  const out = [];
  let step = decoderNext(d);
  while (step) {
    out.push(step.bit);
    step = decoderNext(d);
  }
  return bitsToMessage(out);
}

function decodeStep() {
  const step = decoderNext(decGen);
  if (!step) {
    decoding = false;
    decWalker = null;
    decDigits.pop(); // the terminator 1 started an empty digit
    decText = bitsToMessage(decBits);
    console.log("Decoded:", decText);
    console.log(decText === MESSAGE ? "Round trip OK" : "Round trip FAILED");
    noLoop();
    return;
  }
  const { x, y, bit } = step;
  decWalker = { x, y };
  decBits.push(bit);
  if (bit === 1) decDigits.push(0);
  else decDigits[decDigits.length - 1]++;

  // Text from finished digit pairs (the last digit is still growing until the next 1)
  const finished = decDigits.length - 1;
  const bytes = new Uint8Array(Math.floor(finished / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = decDigits[2 * i] * 16 + decDigits[2 * i + 1];
  }
  decText = new TextDecoder().decode(bytes, { stream: true });
}

// ---------- p5 ----------
function setup() {
  createCanvas(400, 400 + PANEL);

  const input = createInput(MESSAGE);
  input.size(250);
  const button = createButton("Encode");
  button.mousePressed(() => {
    MESSAGE = input.value();
    restart();
  });

  decodeButton = createButton("Decode");
  decodeButton.mousePressed(startDecode);
  decodeButton.hide();

  restart();
}

function restart() {
  bitIndex = 0;
  layer = 1;
  bot = null;
  done = false;
  decoding = false;
  decWalker = null;
  decBits = [];
  decDigits = [];
  decText = "";
  if (decodeButton) decodeButton.hide();
  cols = rows = START_SIZE;
  data = makeGrid(cols, rows);
  occ = makeGrid(cols, rows);
  pend = makeGrid(cols, rows);
  cellSize = width / cols;

  bits = messageToBits(MESSAGE);
  seed = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };
  data[seed.x][seed.y] = 1;
  occ[seed.x][seed.y] = 1;

  spawnBot();
  loop();
}

function draw() {
  for (let i = 0; i < STEPS_PER_FRAME; i++) {
    if (decoding) decodeStep();
    else if (done) break;
    else if (!bot.finished) bot.step();
    else if (bitIndex >= bits.length) finish();
    else spawnBot();
  }

  background(0, 0, 128);
  noStroke();
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (data[x][y] > 0) {
        fill((data[x][y] / layer) * 255);
        rect(x * cellSize, y * cellSize, cellSize, cellSize);
      } else if (SHOW_PATH && (occ[x][y] > 0 || pend[x][y] > 0)) { // pend is the walked path in both modes
        fill(255, 25);
        rect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }

  if (!done) {
    fill(255, 0, 0);
    rect(bot.x * cellSize, bot.y * cellSize, cellSize, cellSize);
  }
  if (decWalker) {
    fill(0, 255, 120);
    rect(decWalker.x * cellSize, decWalker.y * cellSize, cellSize, cellSize);
  }

  if (decoding || decBits.length > 0) drawDecodeTapes();
  else drawTapes();
}


function drawTapes() {
  const y0 = width; 
  const cur = Math.min(bitIndex, bits.length - 1);
  noStroke();
  fill(15);
  rect(0, y0, width, PANEL);

  textFont("monospace");
  textAlign(LEFT, CENTER);
  textSize(11);
  fill(160);
  text("hex", 6, y0 + 12);
  text(`bits  ${bitIndex} / ${bits.length}   layer ${layer}`, 6, y0 + 58);

  const curD = bitDigit[cur] === -1 ? hexStr.length : bitDigit[cur];
  const cw = 14;
  const nHex = Math.floor(width / cw);
  textSize(16);
  textAlign(CENTER, CENTER);
  for (let i = 0; i < nHex; i++) {
    const d = curD - Math.floor(nHex / 2) + i;
    if (d < 0 || d >= hexStr.length) continue;
    if (d === curD) fill(255, 60, 60);
    else if (d < curD) fill(110);
    else fill(235);
    text(hexStr[d], i * cw + cw / 2, y0 + 34);
  }

  const bw = 8;
  const nBits = Math.floor(width / bw);
  for (let i = 0; i < nBits; i++) {
    const b = cur - Math.floor(nBits / 2) + i;
    if (b < 0 || b >= bits.length) continue;
    const written = b < bitIndex;
    if (bits[b] === 1) fill(written ? 150 : 255);
    else fill(written ? 35 : 70);
    noStroke();
    rect(i * bw, y0 + 72, bw - 1, 24);
    if (b === cur && !done) {
      noFill();
      stroke(255, 60, 60);
      strokeWeight(2);
      rect(i * bw, y0 + 71, bw - 1, 26);
    }
  }
  noStroke();
  strokeWeight(1);
}

function finish() {
  done = true;
  console.log(`Encoded ${bits.length} bits into ${layer - 1} rings on a ${cols}x${rows} grid.`);
  noLoop();
  decodeButton.style("display", "inline-block"); // show() would put it on its own line
}

function startDecode() {
  decodeButton.hide();
  decBits = [];
  decDigits = [];
  decText = "";
  decGen = makeDecoder(data, seed.x, seed.y);
  decoding = true;
  loop();
}

function drawDecodeTapes() {
  const y0 = width;
  noStroke();
  fill(15);
  rect(0, y0, width, PANEL);

  textFont("monospace");
  textAlign(LEFT, CENTER);
  textSize(11);
  fill(160);
  text(`decoded bits  ${decBits.length}${decoding ? "" : "  (done)"}`, 6, y0 + 12);
  text("hex", 6, y0 + 56);
  text("text", 6, y0 + 98);

  // Bit tape
  const bw = 8;
  const nBits = Math.floor(width / bw);
  const firstBit = Math.max(0, decBits.length - nBits);
  for (let b = firstBit; b < decBits.length; b++) {
    const i = b - firstBit;
    fill(decBits[b] === 1 ? 255 : 55);
    rect(i * bw, y0 + 22, bw - 1, 22);
    if (b === decBits.length - 1 && decoding) {
      noFill();
      stroke(0, 255, 120);
      strokeWeight(2);
      rect(i * bw, y0 + 21, bw - 1, 24);
      noStroke();
      strokeWeight(1);
    }
  }

  const cw = 14;
  const nHex = Math.floor(width / cw);
  const firstD = Math.max(0, decDigits.length - nHex);
  textSize(16);
  textAlign(CENTER, CENTER);
  for (let d = firstD; d < decDigits.length; d++) {
    fill(d === decDigits.length - 1 && decoding ? color(0, 255, 120) : color(235));
    text(decDigits[d].toString(16), (d - firstD) * cw + cw / 2, y0 + 74);
  }

  textSize(14);
  textAlign(LEFT, CENTER);
  fill(255);
  const shown = decText.replace(/\n/g, " ");
  text(shown.slice(-44), 6, y0 + 118);
}