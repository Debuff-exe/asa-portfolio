// ═══════════════════════════════
// CONSTANTS
// ═══════════════════════════════

const DT = 1 / 120
const G = 9.8
const DISK = 0.5
const HOOP = 1.0
const SPHERE = 0.4

// ═══════════════════════════════
// VECTORS & MATH
// ═══════════════════════════════

function vec(x, y) { return { x, y } }
function add(a, b) { return vec(a.x + b.x, a.y + b.y) }
function sub(a, b) { return vec(a.x - b.x, a.y - b.y) }
function vScale(v, s) { return vec(v.x * s, v.y * s) }
function dot(a, b) { return a.x * b.x + a.y * b.y }
function cross(a, b) { return a.x * b.y - a.y * b.x }
function vMag(v) { return Math.sqrt(v.x ** 2 + v.y ** 2) }
function vNorm(v) { const m = vMag(v); return m === 0 ? vec(0, 0) : vec(v.x / m, v.y / m) }
function perp(v) { return vec(-v.y, v.x) }

// ═══════════════════════════════
// BODIES
// ═══════════════════════════════

function createBody(shape, mass, params = {}) {
  const base = {
    shape,
    mass,
    static: params.static ?? false,
    x: params.x ?? 0,
    y: params.y ?? 0,
    vx: 0,
    vy: 0,
    angle: params.angle ?? 0,
    omega: 0,
    ax: 0,
    ay: 0,
    angAcc: 0,
    
  }

  if (shape === 'circle') {
    const r = params.radius ?? 1
    const c = params.iCoeff ?? DISK
    const col = random(0,10)
    return { ...base, radius: r, I: c * mass * r ** 2, color: col }
  }

  if (shape === 'box') {
    const w = params.width ?? 1
    const h = Math.max(params.height ?? 1, 0.01)
    const col = random(50,60)
    return {
      ...base, width: w, height: h,
      I: (1 / 12) * mass * (w ** 2 + h ** 2),
      color: col
    }
  }

  return base
}

// ═══════════════════════════════
// COLLISION DETECTION
// ═══════════════════════════════

//these stop the program from dividing by infinity for static bodies
function invMass(body) { return body.static ? 0 : 1 / body.mass }
function invI(body) { return body.static ? 0 : 1 / body.I }

//these are the collison detection functions. the box one isnt great
//i should add a broad pass for early outs
function getBoxCorners(box) {
  const cos = Math.cos(box.angle)
  const sin = Math.sin(box.angle)
  const hx = box.width / 2
  const hy = box.height / 2

  // local corner offsets
  const localCorners = [
    { x: hx, y: hy },
    { x: -hx, y: hy },
    { x: -hx, y: -hy },
    { x: hx, y: -hy }
  ]

  // transform corners to world space
  return localCorners.map(c => ({
    x: box.x + (c.x * cos - c.y * sin),
    y: box.y + (c.x * sin + c.y * cos)
  }))
}

function isPointInBox(p, box) {
  const dx = p.x - box.x
  const dy = p.y - box.y

  // project relative point onto box local axes
  const cos = Math.cos(-box.angle)
  const sin = Math.sin(-box.angle)
  const rx = dx * cos - dy * sin
  const ry = dx * sin + dy * cos

  return Math.abs(rx) <= (box.width / 2) + 0.001 &&
    Math.abs(ry) <= (box.height / 2) + 0.001
}

function circleVsBox(circle, box) {
  const d = sub(vec(circle.x, circle.y), vec(box.x, box.y))

  const cos = Math.cos(-box.angle)
  const sin = Math.sin(-box.angle)
  const localX = d.x * cos - d.y * sin
  const localY = d.x * sin + d.y * cos

  const hw = box.width / 2
  const hh = box.height / 2

  const closestX = Math.max(-hw, Math.min(hw, localX))
  const closestY = Math.max(-hh, Math.min(hh, localY))

  const dx = localX - closestX
  const dy = localY - closestY
  const distSq = dx ** 2 + dy ** 2

  if (distSq >= circle.radius ** 2) return null

  const dist = Math.sqrt(distSq)
  const depth = circle.radius - dist

  let nx, ny
  if (dist < 0.0001) {
    const overlapX = hw - Math.abs(localX)
    const overlapY = hh - Math.abs(localY)
    if (overlapX < overlapY) {
      nx = localX > 0 ? 1 : -1
      ny = 0
    } else {
      nx = 0
      ny = localY > 0 ? 1 : -1
    }
  } else {
    nx = dx / dist
    ny = dy / dist
  }

  const cos2 = Math.cos(box.angle)
  const sin2 = Math.sin(box.angle)

  return {
    normal: vec(nx * cos2 - ny * sin2, nx * sin2 + ny * cos2),
    depth,
    point: vec(
      box.x + closestX * cos2 - closestY * sin2,
      box.y + closestX * sin2 + closestY * cos2
    )
  }
}

function circleVsCircle(a, b) {
  const d = sub(vec(a.x, a.y), vec(b.x, b.y))
  const dist = vMag(d)
  const radSum = a.radius + b.radius

  if (dist >= radSum) return null

  const normal = dist === 0 ? vec(1, 0) : vNorm(d)
  return {
    normal,
    depth: radSum - dist,
    point: add(vec(b.x, b.y), vScale(normal, b.radius))
  }
}

function boxVsBox(a, b) {
  const axes = []

  // axes of Box A
  const cosA = Math.cos(a.angle)
  const sinA = Math.sin(a.angle)
  const axX = vec(cosA, sinA)
  const axY = vec(-sinA, cosA)
  axes.push(axX, axY)

  // axes of Box B
  const cosB = Math.cos(b.angle)
  const sinB = Math.sin(b.angle)
  const bxX = vec(cosB, sinB)
  const bxY = vec(-sinB, cosB)
  axes.push(bxX, bxY)

  let minOverlap = Infinity
  let collisionNormal = null

  const d = sub(vec(b.x, b.y), vec(a.x, a.y))

  // projection test across all 4 axes
  for (let i = 0; i < 4; i++) {
    const axis = axes[i]

    // project half extents of Box A onto current testing axis
    const rA = (a.width / 2) * Math.abs(dot(axX, axis)) +
      (a.height / 2) * Math.abs(dot(axY, axis))

    // project half extents of Box B onto current testing axis
    const rB = (b.width / 2) * Math.abs(dot(bxX, axis)) +
      (b.height / 2) * Math.abs(dot(bxY, axis))

    const projectedDistance = Math.abs(dot(d, axis))
    const overlap = rA + rB - projectedDistance

    // if there is no overlap on even a single axis, no collision exists
    if (overlap <= 0) {
      return null
    }

    if (overlap < minOverlap) {
      minOverlap = overlap
      collisionNormal = axis
    }
  }

  if (dot(collisionNormal, d) > 0) {
    collisionNormal = vScale(collisionNormal, -1)
  }

  // extract contact point using interior corner checks
  const cornersA = getBoxCorners(a)
  const cornersB = getBoxCorners(b)
  const insidePoints = []

  for (let p of cornersA) {
    if (isPointInBox(p, b)) insidePoints.push(p)
  }
  for (let p of cornersB) {
    if (isPointInBox(p, a)) insidePoints.push(p)
  }

  let contactPoint
  if (insidePoints.length > 0) {
    // average overlapping corners to create contact point
    let sumX = 0, sumY = 0
    for (let p of insidePoints) {
      sumX += p.x
      sumY += p.y
    }
    contactPoint = vec(sumX / insidePoints.length, sumY / insidePoints.length)
  } else {

    const rB = (b.width / 2) * Math.abs(dot(bxX, collisionNormal)) +
      (b.height / 2) * Math.abs(dot(bxY, collisionNormal))
    contactPoint = add(vec(b.x, b.y), vScale(collisionNormal, rB - minOverlap * 0.5))
  }

  return {
    normal: collisionNormal,
    depth: minOverlap,
    point: contactPoint
  }
}

// ═══════════════════════════════
// IMPULSES
// ═══════════════════════════════

function resolveContact(a, b, contact, dt) {
  const { normal, point, depth } = contact
  const tangent = perp(normal)

  const rA = sub(point, vec(a.x, a.y))
  const rB = sub(point, vec(b.x, b.y))

  // 1. calculate relative velocity at the contact point
  const vA = vec(a.vx - a.omega * rA.y, a.vy + a.omega * rA.x)
  const vB = vec(b.vx - b.omega * rB.y, b.vy + b.omega * rB.x)
  const vRel = sub(vA, vB)

  const vn = dot(vRel, normal)
  const vt = dot(vRel, tangent)

  // early out if they are moving away from each other
  //if (vn >= 0) return

  // 2. comp masses for 1D constraints
  const rnA = cross(rA, normal)
  const rnB = cross(rB, normal)
  const kNormal = invMass(a) + invMass(b) + (rnA ** 2 * invI(a)) + (rnB ** 2 * invI(b))

  const rtA = cross(rA, tangent)
  const rtB = cross(rB, tangent)
  const kTangent = invMass(a) + invMass(b) + (rtA ** 2 * invI(a)) + (rtB ** 2 * invI(b))

  if (kNormal === 0) return

  // 3. normal Impulse

  // this should be on the paramater level but i have the elacisity zero out
  // at low v to stop jitter and energy loss/gain
  const gravityVelocityThreshold = G * dt * 2.0
  const e = Math.abs(vn) < gravityVelocityThreshold ? 0.0 : 0.5 // can chang e with the second vaule
  const target_vn = -(1 + e) * vn

  const jn = Math.max(0, target_vn / kNormal)

  // i have spent to long trying to get friction to behave nicly with 2 let alone 1 coeffecnt
  let jt = -vt / (kTangent); // impulse to stop sliding completely
  const mu = 0.45; 
  const maxFriction = mu * jn;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt)); // this stops it from reversing the objects v




  // 5. apply Impulses
  const totalImpulse = vec(
    jn * normal.x + jt * tangent.x,
    jn * normal.y + jt * tangent.y
  )
  
  a.vx += totalImpulse.x * invMass(a)
  a.vy += totalImpulse.y * invMass(a)
  a.omega += cross(rA, totalImpulse) * invI(a)

  b.vx -= totalImpulse.x * invMass(b)
  b.vy -= totalImpulse.y * invMass(b)
  b.omega -= cross(rB, totalImpulse) * invI(b)

  // 6. position correction
  const totalInvMass = invMass(a) + invMass(b)
  const slop = 0.005
  if (totalInvMass > 0 && depth > slop) {
    const percent = 0.2
    const corrMag = (depth - slop) * percent / totalInvMass

    const corrX = normal.x * corrMag
    const corrY = normal.y * corrMag

    if (!a.static) {
      a.x += corrX * invMass(a)
      a.y += corrY * invMass(a)
    }
    if (!b.static) {
      b.x -= corrX * invMass(b)
      b.y -= corrY * invMass(b)
    }
  }
}

function runContactPipeline(bodies, dt) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const b = bodies[j]
      let contact = null

      if (a.shape === 'circle' && b.shape === 'box') {
        contact = circleVsBox(a, b)
        if (contact) resolveContact(a, b, contact, dt)
      }
      else if (a.shape === 'box' && b.shape === 'circle') {
        contact = circleVsBox(b, a)
        if (contact) {
          contact.normal = vScale(contact.normal, -1)
          resolveContact(a, b, contact, dt)
        }
      }
      else if (a.shape === 'circle' && b.shape === 'circle') {
        contact = circleVsCircle(a, b)
        if (contact) resolveContact(a, b, contact, dt)
      }
      else if (a.shape === 'box' && b.shape === 'box') {
        contact = boxVsBox(a, b)
        if (contact) resolveContact(a, b, contact, dt)
      }
    }
  }
}

// ═══════════════════════════════
// PHYSICS LOOP 
// ═══════════════════════════════

let bodies = []
let simTime = 0
let accumulator = 0

function physicsStep(dt) {
  simTime += dt

  //1: update v using forces and gravity
  for (let b of bodies) {
    if (b.static) continue

    //gravity
    b.vx += 0
    b.vy += -G * dt

    // accumulate other external acceleration
    b.vx += b.ax * dt
    b.vy += b.ay * dt
    b.omega += b.angAcc * dt

    // Reset force accumulators for the next frame
    b.ax = 0; b.ay = 0; b.angAcc = 0
  }

  // 2: iterate for stabiltiy
  for (let iter = 0; iter < 10; iter++) {
    runContactPipeline(bodies, dt)
  }

  // 3: integrate positions using the resolved velocities
  for (let b of bodies) {
    if (b.static) continue
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.angle += b.omega * dt
  }
}

function stepAccumulator(deltams) {
  const frameSeconds = Math.min(deltams / 1000, 0.1)
  accumulator += frameSeconds
  while (accumulator >= DT) {
    physicsStep(DT)
    accumulator -= DT
  }
}

// ═══════════════════════════════
// RENDERER
// ═══════════════════════════════

let SCALE = 30
let offsetX = 200
let offsetY = 200


function drawBodies() {
  colorMode(HSB, 100, 100, 100);
  push()
  translate(offsetX, offsetY)
  scale(SCALE, -SCALE)

  for (let b of bodies) {
    if (b.shape === 'circle') {
      fill(b.color, 50, 100)
      strokeWeight(1 / SCALE)
      circle(b.x, b.y, b.radius * 2)
      stroke(30)
      
      strokeWeight(2 / SCALE)
      line(b.x, b.y,
        b.x + b.radius * Math.cos(b.angle),
        b.y + b.radius * Math.sin(b.angle))
    }

    if (b.shape === 'box') {
      push()
      translate(b.x, b.y)
      rotate(b.angle)
      if (b.static) {
        fill(50, 0, 75) // gray box color  
      } else {
        fill(b.color, 50, 100) // orange box color
      }
      strokeWeight(1 / SCALE)
      rectMode(CENTER)
      rect(0, 0, b.width, b.height)
      pop()
    }
  }
  pop()
}

let ui_on = false

function draw_ui()
{
  if(ui_on)
  {
    let KE_trans = 0
    let KE_rot = 0
    let PE = 0

    for (let b of bodies) 
    {
      if (b.static) continue
      KE_trans += 0.5 * b.mass * (b.vx ** 2 + b.vy ** 2)
      KE_rot += 0.5 * b.I * b.omega ** 2
      PE += b.mass * G * (b.y - b.vy * DT * 0.5)
    }

  const total = KE_trans + KE_rot + PE

    text(
    `  t = ${simTime.toFixed(2)}s\n` +
    `  fps = ${ceil(frameRate())}\n` +
    `  count = ${bodies.length}\n` +
    `  KE trans: ${KE_trans.toFixed(4)} J\n` +
    `  KE rot:   ${KE_rot.toFixed(4)} J\n` +
    `  PE:       ${PE.toFixed(4)} J\n` +
    `  ─────────\n` +
    `  Total:    ${total.toFixed(4)} J`,0,10)
    
  }
}

// ═══════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════


function mousePressed() {
  // Convert mouse screen coordinates to world scale coordinates
  const mx = (mouseX - offsetX) / SCALE
  const my = -(mouseY - offsetY) / SCALE

  // Alternate randomly between spawning boxes and circles
  if (random() > 0.5) {
    bodies.push(createBody('box', random(1.5, 5), {
      x: mx,
      y: my,
      width: random(0.1, 1.4),
      height: random(0.1, 1.4),
      angle: PI //random(TWO_PI)
    }))
  } else {
    bodies.push(createBody('circle', random(1.0, 3.0), {
      x: mx,
      y: my,
      radius: random(0.3, 0.7),
      iCoeff: random(0, 1)
    }))
  }
}

function keyPressed() {
  if (key === 'r') {
    reset_scene();
  }
  if (key === '1') {
    scene = 'basic_shapes'
    reset_scene()
  }
  if (key === '2') {
    scene = 'rolling_race'
    reset_scene()
  }
  if (key === 'u'){
    if(!ui_on) ui_on = true; else ui_on = false
  }
}

// ═══════════════════════════════
// EXPERIMENTS
// ═══════════════════════════════
scene = 'rolling_race'

function basic_shapes(){
  SCALE = 60
  scene = 'basic_shapes'
  offsetX = 0
  offsetY = 0

  const ground = createBody('box', 1, {
    static: true,
    x: 0, y: -13,
    width: 150, height: 0.4,
    angle: 0
  })
  bodies.push(ground)

  const circle = createBody('circle', 2, {
    radius: 0.4,
    x: 6.0,
    y: 0
  })
  bodies.push(circle)

  const box = createBody('box', 3, {
    x: 8,
    y: 0,
    width: 0.8,
    height: 0.8,
  })
  bodies.push(box)
}

function rollingRace() {
  scene = 'rolling_race'
  SCALE = 60
  offsetX = 2*230
  offsetY = 2*250

  const angle = 20 * (Math.PI / 180)
  const rampLength = 10
  const radius = 0.4

  // static ramp
  bodies.push(createBody('box', 1, {
    x: -1, y: 1,
    width: rampLength, height: 0.2,
    angle: angle, static: true
  }))

  // static ground rect
  bodies.push(createBody('box', 1, {
    x: 0, y: -4,
    width: 150, height: 0.4,
    angle: 0, static: true
  }))

  const normX = -Math.sin(angle)
  const normY = Math.cos(angle)
  const dirX = Math.cos(angle)
  const dirY = Math.sin(angle)

  const startDist = rampLength / 4
  const spawnX = -1 + (dirX * startDist) + (normX * (radius + 0.1))
  const spawnY = 1 + (dirY * startDist) + (normY * (radius + 0.1))

  // circle 1
  bodies.push(createBody('circle', 2, {
    radius,
    iCoeff: HOOP,
    x: spawnX,
    y: spawnY
  }))

}

function reset_scene() {
  bodies = [];
  if (scene === 'basic_shapes') basic_shapes();
  if (scene === 'rolling_race') rollingRace();
}

// ═══════════════════════════════
// MAIN
// ═══════════════════════════════

function setup() {
  createCanvas(800, 800)
  rollingRace()
}

function draw() {
  stepAccumulator(deltaTime)
  background(255)
  drawBodies()
  draw_ui()
}





















