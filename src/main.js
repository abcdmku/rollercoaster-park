import './style.css'
import { gameId, readSetting, parkName } from './identity.js'
import { ParkSound, buildSound } from './sound.js'
import { musicChoices, rideMusic } from './rideAudio.js'
import { mapBackground, extent } from './guideMap.js'
import { byGate } from './outing.js'
import { memberRows, invitation, meet, followFriend } from './company.js'
import {
  walkTo,
  startWalk,
  recoverWalk,
  retraceQueue,
  look,
  tileOf,
  interaction,
  nearestGuest,
  guestPosition,
  trackVisitor,
} from './walk.js'
import {
  passFor,
  pocket,
  transactVisit,
  unavailable,
  dropPass,
  personalSave,
  rideParty,
  atEntrance,
} from './visit.js'
import { WalkHUD } from './walkHud.js'
import { Coop } from './coop.js'
import { lobby } from './lobby.js'
import { windows } from './panels.js'
import {
  junctionLine,
  cavernLine,
  template,
  families,
  stationCost,
  familyOf,
  rideName,
} from './families.js'
import { count, vehicles, markers, trainLimit, stationHeight, headOffset } from './blocks.js'
import { capacity, carCount, queueEntry, resetRide, setTrainCount } from './operations.js'
import {
  available,
  benefit,
  goalText,
  score,
  objectives,
  funding,
  advertise,
  stockCost,
  projectName,
} from './management.js'
import { createScenario } from './scenarios.js'
import { decodePark } from './save.js'
import { icon } from './icons.js'
import { View } from './view.js'
import { keepFresh } from './freshness.js'
import { CameraMotion } from './cameraMotion.js'
import { CashLabels } from './cashLabels.js'

import { Kit, V, T } from './kit.js'
import { imageFor } from './thumbnails.js'
import {
  defaultPiece,
  replaceBrake,
  sections,
  directions,
  design,
  advance,
  isBend,
  validateDesign,
  routeHome,
  stationTiles,
  report,
} from './track.js'
import {
  changeDraft,
  editTrack,
  complete,
  setGate,
  stations,
  missingStation,
  gateChoices,
  gateError,
  autoGates,
  extendPath,
  pathSection,
  nearestPlot,
} from './build.js'
import { skies } from './lighting.js'
import { paintOpening } from './loading.js'
import { drawGrid, drawDraft, highlight, trestle, booth, lift, pointer } from './site.js'
import { height, pathY, ground, near } from './park.js'
import {
  LIMIT,
  DAY,
  PI,
  key,
  cells,
  clamp,
  goods,
  scenarios,
  jobs,
  money,
  active,
  dateOf,
  weather,
  newPark,
  connect,
  step,
  pay,
  showCash,
  watchCash,
  wages,
  monthlyUpkeep,
  upkeep,
  person,
  notice,
  checkBuild,
  build,
  visitors,
} from './park.js'

const $ = (q) => document.querySelector(q),
  root = $('#ui'),
  canvas = $('#park')
let opening = $('#opening')
const tools = {
  select: 'Select',
  rides: 'Rides',
  shops: 'Shops',
  paths: 'Paths',
  scenery: 'Scenery',
  terrain: 'Terrain',
  staff: 'Staff',
  remove: 'Remove',
}
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const button = (act, text, cls = '', tip = '') =>
  '<button class="key ' +
  cls +
  '" data-act="' +
  act +
  '" ' +
  (tip ? 'aria-label="' + esc(tip) + '" data-tip="' + esc(tip) + '"' : '') +
  '>' +
  text +
  '</button>'
const row = (a, b) => '<div class="line"><span>' + a + '</span><span>' + b + '</span></div>'
const bar = (...items) => '<div class="actions">' + items.join('') + '</div>'
const hint = (text) => '<div class="description">' + text + '</div>'
const inset = (text) => '<div class="inset">' + text + '</div>'
const list = (items) => '<div class="list">' + items.join('') + '</div>'
const head = (text) => '<div class="heading">' + text + '</div>'
const meter = (type, label, value) =>
  '<div class="row">' +
  label +
  '<div class="row">' +
  button(type + ':-1', '-', 'decrease') +
  value +
  button(type + ':1', '+', 'increase') +
  '</div></div>'
const rename = (name) =>
  '<form id="rename" class="row"><input aria-label="Name" value="' +
  esc(name) +
  '" maxlength="26" required><button type="submit" class="key">Rename</button></form>'
const storage = gameId + '-save-v1'
const slotKey = (id) => storage + '-' + id
let autoSave = false,
  lastAuto = 0,
  pendingSlot = ''
try {
  autoSave = readSetting(slotKey('enabled')) === 'yes'
} catch {}
function saveSlot(id) {
  try {
    localStorage.setItem(slotKey(id), personalSave(s, owner()))
    if (id !== 'auto') message('Saved in slot ' + id)
  } catch {
    if (id === 'auto') autoSave = false
    message('Storage full or unavailable. Use Export file.', true)
  }
}
function library() {
  let html =
    bar(toggle('autosave', autoSave ? 'Autosave on' : 'Autosave off', autoSave)) +
    hint('Autosave keeps a separate copy every three park days while the game runs.')
  for (let id of ['auto', '1', '2', '3']) {
    let data
    try {
      data = JSON.parse(readSetting(slotKey(id)))
    } catch {}
    const label = id === 'auto' ? 'Autosave' : 'Slot ' + id
    html += field(
      label,
      (data
        ? row(esc(parkName(data)), dateOf(data).label) + row('Guests', esc(data.guests))
        : hint('Empty')) +
        bar(
          id === 'auto' ? '' : button('slotwrite:' + id, data ? 'Replace' : 'Save here'),
          data ? button('slotread:' + id, 'Load', 'good') : '',
        ),
    )
  }
  return html + bar(button('menu', 'Back'))
}
await paintOpening()
let s = newPark(document.body.dataset.start || 'pine'),
  net = connect(s),
  view = new View(canvas, s, { net })
const shadingKey = gameId + '-pixel-shading'
const waterKey = gameId + '-reflections'
const performanceKey = gameId + '-performance-mode'
try {
  const shading = readSetting(shadingKey)
  if (shading === 'on' || shading === 'pixel') view.finish = 'pixel'
  if (shading === 'off' || shading === 'smooth') view.finish = 'smooth'
  if (shading === 'classic') view.finish = 'classic'
  if (shading === 'fine') view.finish = 'fine'
  view.reflections = readSetting(waterKey) !== 'off'
  const mode = readSetting(performanceKey)
  if (mode === 'fast' || mode === 'on') view.budget.select('fast')
  if (mode === 'full') view.budget.select('full')
} catch {
  // Use device defaults when site storage is unavailable.
}
function rememberView(key, value) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : value ? 'on' : 'off')
  } catch {
    // The choice still applies to the current session.
  }
}
let speed = 1,
  lastSpeed = 1,
  tool = 'select',
  item = '',
  rotation = 0,
  panel = '',
  selected = null,
  piece = defaultPiece(),
  stationSize = 4,
  stationDepth = 0,
  brakeSite = -1,
  gateMode = '',
  gateIndex = 0,
  dig = false,
  tab = 'all',
  rideTab = 'summary',
  cursor = null,
  stepPath = false,
  pathDir = 0,
  pathRise = 0,
  brushSize = 1,
  gridLock = false,
  proposal = null,
  optionsAt = null

let family = 'custom'
let layout = null,
  terrace = false
let hover = null,
  undoStack = [],
  drag = null,
  panKeys = new Set(),
  tick = 0,
  tipTimeout,
  toastTimeout,
  sound = new ParkSound(),
  follow = null
let activePosition = null,
  positionPanel = null
root.innerHTML = `
<div class="cash-labels" aria-hidden="true"></div>
<button data-act="coop" class="room-status" hidden></button>
<div class="hud top">
  <div class="bank system">
    ${button('menu', icon('park'), '', 'Park menu') + button('save', icon('save'), 'aux', 'Save park (Ctrl + S)')}
    <i></i>
    ${['pause', 'play', 'fast', 'turbo'].map((id, i) => button('speed:' + i, icon(id, 23), 'speed', ['Pause (Space)', 'Play', 'Double speed', 'Four times speed'][i])).join('')}
    <i></i>
    ${[
      ['out', 'zoomOut', 'Zoom out (-)'],
      ['in', 'zoomIn', 'Zoom in (+)'],
      ['left', 'left', 'Turn left (Q)'],
      ['right', 'right', 'Turn right (E)'],
      ['map', 'map', 'Park map (M)'],
      ['views', 'eye', 'View options'],
    ]
      .map(([a, id, t]) => button(a, icon(id), ['left', 'views'].includes(a) ? 'aux' : '', t))
      .join('')}
  </div>
  <button class="brand" data-act="overview" data-tip="Park information and goals"><span id="name"></span></button>
  <div class="bank buildbank">
    ${['select', 'terrain', 'water', 'scenery', 'paths', 'rides', 'shops', 'remove'].map((id) => button(id === 'water' ? 'water' : 'tool:' + id, icon(id), id === 'water' ? 'aux' : '', id === 'water' ? 'Water' : tools[id] + ' (' + (Object.keys(tools).indexOf(id) + 1) + ')')).join('')}
    <i></i>
    ${button('attractions', icon('list'), 'admin', 'Rides and shops') + button('tool:staff', icon('staff'), 'admin', 'Staff (7)') + button('guests', icon('people'), 'admin aux', 'Guests') + button('finance', icon('money'), 'admin aux', 'Finances')}
  </div>
</div>
<div class="hud status">
 <div class="ledger">
   <button data-act="finance" data-tip="Finances">${icon('money', 22)}<span id="cash"></span></button>
   <button data-act="guests" data-tip="Guest list">${icon('people', 21)}<span id="count"></span></button>
   <button data-act="overview" data-tip="Park rating" class="rating">${icon('star', 18)}<span class="gauge"></span><span id="rating"></span></button>
 </div>
 <button class="bulletin" data-act="events" hidden></button>
 <div class="calendar"><div class="optics">${button('walk', icon('walk', 26) + '<span>Walk</span>', 'good', 'Walk as a guest (X)')}${button('camera', icon('camera', 26), '', 'Switch isometric / perspective (V)')}${button('lighting', icon('twilight', 26), '', 'Cycle day, sunset and night (L)')}</div><button data-act="events" id="date"></button><button data-act="overview" id="weather"></button></div>
</div>
<div class="minimap"><div class="title">Park map ${button('map', icon('close', 13), '', 'Close map')}</div><canvas id="map" width="520" height="520" aria-label="Park map"></canvas></div>
<section class="panel" hidden><div class="title"><span></span>${button('close', icon('close', 18), 'bad', 'Close (Esc)')}</div><div class="content"></div></section>
<div class="invite bank" role="status" hidden></div>
<div class="toast" role="status" hidden></div><div class="tip" hidden></div>
<div class="pov" hidden><strong class="onboard" hidden></strong><button class="key good" data-act="glance" hidden></button><button class="key" data-act="nexttrain" hidden></button>${button('exit', 'Exit ride (Esc)', 'good') + button('speed:0', icon('pause', 20), '', 'Pause') + button('speed:1', icon('play', 20), '', 'Play')}</div>
<input type="file" accept=".json" id="import" hidden>`
const walkHUD = new WalkHUD(root, { button, esc, canvas })
const cameraMotion = new CameraMotion(view)
const cashKey = gameId + '-cash-labels'
const cashLabels = new CashLabels($('.cash-labels'), readSetting(cashKey) !== 'off')
const popup = $('.panel'),
  content = $('.content'),
  tip = $('.tip'),
  toast = $('.toast')
const coop = new Coop({
  park: () => s,
  network: () => net,
  resume: () => setSpeed(1),
  speed: () => speed,
  note: message,
  update: () => {
    sync()
    if (panel === 'coop') {
      const typing = $('#chat input'),
        value = typing?.value,
        focused = typing && typing === document.activeElement
      render()
      const next = $('#chat input')
      if (next && value) next.value = value
      if (next && focused) next.focus()
    }
  },
  visit: (id, request) => {
    if (request?.kind === 'queue') {
      const ride = net.byId[request.id]
      const tail = ride && queueEntry(net, ride, request.index)
      const p = id === 'solo' ? view.walk : coop.outing.poses.get(id)
      if (!tail || !byGate(net, p, tail)) throw Error('Walk to the back of the queue first')
    }
    return transactVisit(s, net, id, request)
  },
  dropPass: (id) => dropPass(s, net, id),
  endVisits: (id) => {
    for (const pass of [...(s.passes || [])]) if (pass.pass !== id) dropPass(s, net, pass.pass)
    const p = passFor(s, id)
    if (p) {
      p.pass = 'solo'
      delete p.party
    }
  },
  replace: receivePark,
  receipt: (event) => cashLabels.add(event),
})
function displayCash(event) {
  // Only the host's simulation confirms sales and bills in a shared park.
  if (['ticket', 'sale', 'upkeep'].includes(event.kind)) {
    if (coop.guest) return
    if (coop.host && coop.members.length > 1) coop.receipts.push(event)
  }
  cashLabels.add(event)
}
watchCash(s, displayCash)
function receivePark(saved, clock, { first, correction, own, remap }) {
  let target = selected?.id
  if (remap) target = new Map(remap).get(target) || target
  speed = clock
  if (clock) lastSpeed = clock
  if (correction) {
    s = saved.s
    net = saved.net
    watchCash(s, displayCash)
    view.dirty = true
  } else {
    if (!own) undoStack = []
    if (!own && JSON.stringify(s.draft) !== JSON.stringify(saved.s.draft)) {
      proposal = null
      if (item === 'custom') close()
    }
    s = saved.s
    net = saved.net
    watchCash(s, displayCash)
    if (first) {
      cashLabels.clear()
      const onFoot = !!view.walk
      cameraMotion.cancel()
      view.home()
      if (onFoot) {
        view.walk = startWalk(s, net, view)
        if (view.walk) view.walk.meetOnJoin = true
      }
      view.cut = false
      view.cameraUpdate()
      follow = null
    }
    if (view.riding && !net.byId[view.riding]) view.riding = null
    if (target) selected = net.byId[target] || s.people.find((p) => p.id === target)
    if (target && !selected) close()
    updateWorld(saved.net)
    if (panel && panel !== 'coop') render()
  }
  if (target) {
    selected = net.byId[target] || s.people.find((p) => p.id === target)
    if (!selected) close()
  }
  logEntry = s.log[0]
  lastAuto = s.time
  sync()
}
sound.listen()
function message(text, error = false) {
  if (error) sound.play('error')
  clearTimeout(toastTimeout)
  toast.hidden = false
  toast.textContent = text
  toast.classList.toggle('error', error)
  toastTimeout = setTimeout(() => (toast.hidden = true), 2600)
}
function tooltip(text, x, y, delay = 0) {
  clearTimeout(tipTimeout)
  if (!text) {
    tip.hidden = true
    return
  }
  function show() {
    tip.hidden = false
    tip.textContent = text
    tip.style.left = clamp(x - tip.offsetWidth / 2, 5, innerWidth - tip.offsetWidth - 5) + 'px'
    tip.style.top = (y < 90 ? y + 37 : y - tip.offsetHeight - 19) + 'px'
  }
  if (delay) tipTimeout = setTimeout(show, delay)
  else show()
}
root.addEventListener('pointerover', (e) => {
  let b = e.target.closest('[data-tip]')
  if (b?.classList.contains('tile')) {
    hoverTile(b.dataset.act.split(':')[1])
    return
  }
  if (b && !b.contains(e.relatedTarget)) tooltip(b.dataset.tip, e.clientX, e.clientY, 440)
})
root.addEventListener('pointerout', (e) => {
  if (e.target.closest('button')) tooltip()
})
function updateStats() {
  const badge = $('.room-status')
  badge.hidden = !!view.walk || !!view.riding || (!coop.ready && !view.cut)
  badge.dataset.act = coop.ready ? 'coop' : 'cut'
  badge.textContent =
    (view.cut ? 'Cutaway · U' : '') +
    (view.cut && coop.ready ? '  /  ' : '') +
    (coop.ready
      ? coop.members.length + (coop.members.length === 1 ? ' player · ' : ' players · ') + coop.code
      : '')
  $('#name').textContent = s.name
  $('#cash').textContent = s.mode === 'free' ? 'Unlimited' : money(s.cash)
  $('#count').textContent = s.guests.toLocaleString('en-US') + ' guests'
  $('.gauge').style.setProperty('--rate', Math.round(s.rating * 20) + '%')
  const bulletin = $('.bulletin')
  bulletin.hidden = !s.draft && speed !== 0 && !s.log.length
  bulletin.textContent = s.draft
    ? families[s.draft.family || 'custom'].name + ' under construction  •  Resume'
    : speed === 0
      ? 'Game paused'
      : s.log[0]?.message || ''
  bulletin.dataset.act = s.draft ? 'resume' : speed === 0 ? 'speed:1' : 'events'
  $('#rating').textContent = s.rating.toFixed(1)
  $('#date').textContent = dateOf(s).label
  let w = weather(s)
  $('.optics [data-act=camera]').classList.toggle('on', view.perspective)
  $('.optics [data-act=lighting]').classList.toggle('on', view.lighting !== 0)
  $('#weather').innerHTML =
    icon(w.sky === 'sun' && view.lighting === 2 ? 'moon' : w.sky, 24) + w.temp + '°F'
}
function sync() {
  updateStats()
  root.querySelectorAll('[data-act^="tool:"],[data-act^="speed:"]').forEach((el) => {
    let [a, b] = el.dataset.act.split(':')
    let on = a === 'tool' ? tool === b : speed === [0, 1, 2, 4][+b]
    el.classList.toggle('on', on)
    el.setAttribute('aria-pressed', on)
  })
  for (let el of root.querySelectorAll('.hud,.minimap')) el.hidden = !!(view.riding || view.walk)
  const walking = view.walk && !view.riding
  walkHUD.show(s, net, walking ? view.walk : null, speed, owner(), coop.visitPending, coop)
  const card = $('.invite')
  const content = invitation(coop, { esc, button })
  if (card.dataset.html !== content) {
    card.dataset.html = content
    card.innerHTML = content
  }
  card.hidden = !content || !!view.riding || !!view.walk?.watch || !!view.walk?.attached
  card.classList.toggle('over-map', !view.walk)
  root.classList.toggle('friends-open', panel === 'coop')
  canvas.classList.toggle('walking', !!walking)
  if (view.grid && view.walk) view.grid.visible = false
  $('.pov').hidden = !view.riding
  const cycle = $('.pov [data-act="nexttrain"]'),
    ride = net.byId[view.riding]
  cycle.hidden = !!view.walk || !ride || count(ride) < 2
  const watching = view.walk?.watch && s.people.find((g) => g.id === view.walk.watch)
  $('.pov .onboard').hidden = !view.walk
  if (view.walk && ride)
    $('.pov .onboard').textContent =
      (watching ? watching.name + ' · ' : '') +
      ride.name +
      (count(ride) > 1 ? ' · Train ' + (view.trainIndex + 1) : '')
  const glance = $('.pov [data-act=glance]')
  glance.hidden = true
  if (view.walk && ride && !watching && myPass()?.party) {
    const seats = coop.outing.friends.filter((f) => f.pass?.party === myPass().party && f.pass.seated)
    if (seats.length) $('.pov .onboard').textContent += ' · With ' + seats.map((f) => f.name).join(', ')
    const partner = rideParty(s, myPass())?.partner
    const mate = seats.find((f) => f.pass === partner)
    if (mate) {
      glance.hidden = false
      glance.textContent = view.glance ? 'Look ahead' : 'Look at ' + mate.name
    }
  }
  $('.pov [data-act=exit]').textContent = watching ? 'Stop following' : 'Exit ride (Esc)'
  if (!cycle.hidden) {
    view.trainIndex = (view.trainIndex || 0) % count(ride)
    cycle.textContent = 'Train ' + (view.trainIndex + 1) + ' / ' + count(ride) + ' ›'
  }
  drawMap()
}
// Pointer events can arrive faster than the display. Paint the latest viewport
// once on the next frame and let the main view pan at the full refresh rate.
let mapPending = false,
  lastMap = -Infinity
function drawMap() {
  mapPending = true
}
function paintMap(now) {
  if (!mapPending || view.walk || view.riding || now - lastMap < 1000 / 30) return
  mapPending = false
  if (!$('.minimap').classList.contains('big')) return
  lastMap = now
  const map = $('#map'),
    ctx = map.getContext('2d'),
    width = map.width,
    h = map.height,
    scale = width / 69
  ctx.resetTransform()
  ctx.fillStyle = '#547f32'
  ctx.fillRect(0, 0, width, h)
  ctx.translate(width / 2, h / 2)
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(mapBackground(s), -extent, -extent, extent * 2, extent * 2)
  let corners = [
    [0, 0],
    [innerWidth, 0],
    [innerWidth, innerHeight],
    [0, innerHeight],
  ]
  ctx.beginPath()
  for (let [x, y] of corners) {
    let c = view.tile(x, y)
    ctx.lineTo(c[0], c[1])
  }
  ctx.closePath()
  ctx.strokeStyle = '#17233a'
  ctx.lineWidth = 1.27
  ctx.stroke()
  ctx.strokeStyle = '#fff9d9'
  ctx.lineWidth = 0.73
  ctx.stroke()
  ctx.resetTransform()
  for (const f of coop.outing.friends)
    if (f.pose) {
      ctx.fillStyle = f.color
      ctx.lineWidth = 3
      ctx.strokeStyle = '#163326'
      ctx.beginPath()
      ctx.arc(width / 2 + f.pose.x * scale, h / 2 + f.pose.z * scale, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  ctx.font = '28px "Jersey 10"'
  ctx.lineWidth = 5
  ctx.strokeStyle = '#162136'
  ctx.fillStyle = 'white'
  ctx.strokeText('N', 8, 26)
  ctx.fillText('N', 8, 26)
}
function mapPan(e) {
  cameraMotion.cancel()
  let rect = $('#map').getBoundingClientRect()
  view.cx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 69, -31, 31)
  view.cz = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 69, -31, 31)
  follow = null
  view.cameraUpdate()
  drawMap()
}
$('#map').onpointerdown = (e) => {
  $('#map').setPointerCapture(e.pointerId)
  mapPan(e)
}
$('#map').onpointermove = (e) => {
  if ($('#map').hasPointerCapture(e.pointerId)) mapPan(e)
}
function clearGuide() {
  hover = null
  view.clear(view.guide)
  view.guide = null
  view.hideGhost()
  tooltip()
  if (item === 'custom' && !s.draft) drawDraft(view, null)
  if (gateMode && selected) showGates()
  if (item && stepPath && cursor) showSection()
}
function close() {
  popup.hidden = true
  panel = ''
  tool = 'select'
  item = ''
  rotation = 0
  gateMode = ''
  gateIndex = 0
  brakeSite = -1
  dig = false
  stepPath = false
  cursor = null
  proposal = null
  optionsAt = null
  drawDraft(view, s.draft, null, false)
  drawGrid(view, gridLock)
  tab = 'all'
  rideTab = 'summary'
  layout = null
  terrace = false
  selected = null
  positionPanel = null
  canvas.className = ''
  clearGuide()
  sync()
}
function show(id, b, upper = false) {
  if (panel !== id && id === 'building') rideTab = 'summary'
  if (panel !== id) {
    positionPanel = null
    content.scrollTop = 0
  }
  panel = id
  selected = b
  popup.hidden = false
  popup.classList.toggle('upper', upper)
  if (!positionPanel) {
    popup.style.left = ''
    popup.style.top = ''
    popup.style.bottom = ''
  }
  render()
}
function setTool(t, ride) {
  if (['terrain', 'scenery', 'shops', 'staff'].includes(t)) view.cut = false
  close()
  tool = t
  sync()
  if (t === 'select') return
  if (t === 'rides' && s.draft) {
    show('rides')
    act('pick:custom')
    return
  }
  if (t === 'paths' || t === 'terrain') {
    item = t === 'paths' ? 'path' : 'raise'
    if (ride) {
      const queue = missingQueue(ride)
      const disconnected = stations(ride).findIndex((st) => !st.connected)
      focusPaths(ride, queue >= 0 ? queue : Math.max(0, disconnected))
    }
    canvas.className = 'build'
    drawGrid(view, true)
  }
  if (t === 'remove') {
    item = t
    canvas.className = 'build'
  }
  show(t, ride)
}
function setSpeed(n) {
  if (coop.guest) return message('The host controls park time')
  if (n) lastSpeed = n
  speed = n
  sync()
}
function center(b) {
  cameraMotion.cancel()
  follow = null
  view.cx = b.x
  view.cz = b.z
  view.cameraUpdate()
  drawMap()
}
function updateWorld(connected) {
  net = connected || connect(s)
  if (view.walk && !recoverWalk(view.walk, net)) view.walk = null
  view.rebuild(s, net)
  drawGrid(view, gridLock || !!item || !!gateMode)
  clearGuide()
  sync()
}
function rememberUndo(state) {
  undoStack.push(state)
  if (undoStack.length > 20) undoStack.shift()
}
function snapshot() {
  rememberUndo({
    objects: structuredClone(s.objects),
    paths: { ...s.paths },
    decks: { ...s.decks },
    cursor: cursor ? { ...cursor } : null,
    land: { ...s.land },
    cash: s.cash,
    spent: s.expenses,
    today: s.today,
  })
}
function undo() {
  if (stepPath && cursor?.count === 0) {
    cursor = null
    clearGuide()
    render()
    return
  }
  if (item === 'custom') {
    if (brakeSite >= 0) {
      brakeSite = -1
      render()
      return
    }
    if (proposal) {
      proposal = null
      render()
      return
    }
    if (!s.draft) return
    let next = s.draft.pieces.length ? { ...s.draft, pieces: s.draft.pieces.slice(0, -1) } : null
    const last = s.draft.pieces.at(-1)
    changeDraft(s, net, next)
    piece = last ? { ...last } : defaultPiece()
    if (last?.dig) {
      view.cut = true
      dig = true
    }
    clearGuide()
    sync()
    render()
    return
  }
  let state = undoStack.pop()
  if (!state) return message('No construction to undo')
  if (state.musicId !== undefined) {
    const ride = net.byId[state.musicId]
    if (!ride) return
    if (state.music == null) delete ride.music
    else ride.music = state.music
    if (panel) render()
    return message('Ride music restored')
  }
  if (s.draft) {
    let restored = {
      ...s,
      objects: state.objects,
      paths: state.paths,
      land: state.land,
      decks: state.decks,
      people: [],
    }
    let issue = validateDesign(restored, connect(restored), s.draft)
    if (issue) {
      undoStack.push(state)
      return message('Undo blocked by unfinished track', true)
    }
  }
  let current = new Map(s.objects.map((b) => [b.id, b]))
  let restoredRide
  s.objects = state.objects.map((old) => {
    let now = current.get(old.id)
    if (!now) {
      if (goods[old.type].time) restoredRide = old
      return old
    }
    current.delete(old.id)
    if (
      JSON.stringify(stations(now).map((st) => st.ports)) !==
      JSON.stringify(stations(old).map((st) => st.ports))
    )
      return { ...now, ports: old.ports, stops: old.stops, open: old.open, testing: false }
    return now
  })
  if (stepPath) cursor = state.cursor || null
  s.paths = state.paths
  s.decks = state.decks
  s.land = state.land
  s.cash += state.change
  s.today += state.change
  s.expenses -= state.billed
  const site = restoredRide || [...current.values()].find((b) => goods[b.type].time)
  if (site) showCash(s, site, state.change, 'undo')
  updateWorld()
  if ((panel === 'paths' || gateMode) && selected) {
    // Undoing gate work may replace the ride object or remove it altogether.
    const ride = net.byId[selected.id]
    if (!ride) close()
    else if (gateMode || missingStation(ride) >= 0) return openGates(ride)
    else selected = ride
  } else if (panel === 'building' || panel === 'guest') close()
  if (panel) render()
  message('Construction undone')
}
function costChange() {
  let last = undoStack.at(-1)
  last.change = s.mode === 'free' ? 0 : last.cash - s.cash
  last.billed = s.expenses - last.spent
}
function owner() {
  return coop.guest ? coop.id : 'solo'
}
function myPass() {
  return passFor(s, owner())
}
function walkToGate() {
  const q = coop.outing.invite,
    p = view.walk
  if (!q || !p) return
  p.friend = null
  if (byGate(net, p, q.at)) p.trip = null
  else if (!walkTo(p, net, q.at, q.name)) return message('This entrance is no longer reachable', true)
  p.prefer = q.id
  p.invitation = q.serial
  walkHUD.reset()
  sync()
}
function groupAction(action) {
  const p = view.walk
  if (action === 'leave') {
    if (p?.invitation) p.trip = null
    return coop.outing.request('leave')
  }
  if (view.riding || p?.watch || p?.attached || p?.standby || myPass()?.target)
    throw Error('Finish your current visit first')
  if (action === 'join') {
    if (!p) toggleWalk()
    if (panel) close()
    if (!view.walk) return
    walkHUD.reset()
    view.walk.friend = view.walk.trip = null
  }
  const site = action === 'invite' ? interaction(s, net, view.walk) : null
  if (action === 'invite' && (!site || site.food)) throw Error('Meet at the ride entrance first')
  coop.outing.location(view.walk, performance.now(), true)
  coop.outing.request(action, site)
}
function findFriend(id, trail) {
  const f = coop.outing.friends.find((f) => f.id === id)
  if (!f?.pose || f.pass?.queuing) throw Error('Your friend is no longer on foot')
  if (view.riding || view.walk?.attached || view.walk?.standby || coop.outing.joined)
    throw Error('Leave the group or line first')
  if (!view.walk) toggleWalk()
  if (!view.walk) return
  if (view.walk.watch) stopWatching()
  close()
  walkHUD.reset()
  const p = view.walk
  if (trail) {
    p.trip = null
    p.friend = f.id
    p.followLook = 0
  } else meet(p, net, f)
  view.dirty = view.cameraChanged = true
  sync()
}
function updateCompany(now, dt) {
  const outing = coop.outing,
    p = view.walk
  view.friends = outing.friends
  view.ownTicket = myPass()
  if (p?.meetOnJoin && view.friends.some((f) => f.pose)) {
    const same = view.friends.find(
      (f) => f.pose && !f.pass?.queuing && Math.hypot(p.x - f.pose.x, p.z - f.pose.z) < 0.45,
    )
    if (same && !p.trip && !p.attached) meet(p, net, same)
    p.meetOnJoin = false
    view.dirty = view.cameraChanged = true
  }
  if (p && outing.joined && !p.attached && p.invitation !== outing.invite.serial) {
    p.invitation = outing.invite.serial
    if (outing.invite.leader !== coop.id) walkToGate()
    else p.friend = null
  }
  if (p?.invitation && !outing.joined) {
    if (p.trip?.at && p.prefer === outing.lastRide) p.trip = null
    p.invitation = null
  }
  if (outing.joined) outing.lastRide = outing.invite.id
  if (p?.friend && !view.riding) {
    const friend = view.friends.find((f) => f.id === p.friend)
    const yaw = p.yaw
    if (!followFriend(p, net, friend, dt)) message('Your friend is no longer on this path')
    if (yaw !== p.yaw) view.cameraChanged = view.dirty = true
  }
  if (!coop.ready) return
  outing.location(p && !p.watch && !view.riding ? p : null, now)
  outing.advance(now)
  if (now - tick > 420 && !p && view.friends.length) drawMap()
  if (now - tick > 420 && panel === 'coop') {
    const list = $('.room-people')
    if (list) {
      const html = memberRows(coop, { button, esc })
      if (list.dataset.last !== html) {
        list.innerHTML = html
        list.dataset.last = html
      }
    }
  }
}
function watchGuest(g) {
  if (coop.outing.joined) return message('Leave the ride group before following a guest')
  if (!g || g.job) return message('No guest to follow here')
  if (!view.walk) toggleWalk(g)
  const p = view.walk
  if (!p || p.attached || coop.visitPending) return
  p.trip = p.standby = null
  p.friend = null
  p.watch = g.id
  p.freeLook = 0
  p.pitch = 0.08
  trackVisitor(p, g, net, 0, walkHUD.reduced, true)
  drag = null
  walkHUD.reset()
  sync()
}
function stopWatching() {
  const p = view.walk
  view.riding = null
  p.watch = null
  p.freeLook = 0
  drag = null
  walkHUD.reset()
  recoverWalk(p, net)
  view.dirty = view.cameraChanged = true
  sync()
}
function leaveLine() {
  const account = myPass()
  if (account?.queuing || account?.seated) coop.visit({ kind: 'leave', id: account.target })
  view.walk.standby = null
  visitFrame(0)
  sync()
}
function useCounter(action) {
  const p = view.walk
  if (coop.outing.joined) return message('Use the ride invitation to queue together')
  if (p.friend) return
  if (coop.visitPending || p.attached || p.standby || p.watch || walkHUD.guide || p.trip) return
  const site = interaction(s, net, p)
  if (!site && atEntrance(p) && myPass()?.spent) {
    coop.visit({ kind: 'renew' })
    sync()
    return
  }
  if (!site) return message('Walk up to a ride or food stand')
  if ((action === 'buy' && !site.food) || (action === 'board' && site.food)) return
  const request = {
    kind: site.food ? 'buy' : 'queue',
    id: site.ride.id,
    index: site.index,
    price: site.ride.price,
  }
  const issue = unavailable(s, site, myPass() || pocket)
  if (issue && issue !== 'Queue full') return message(issue, true)
  if (myPass()?.target) return message('Finish your food or drink first')
  if (coop.guest && !site.food) coop.outing.location(p, performance.now(), true)
  if (issue) p.standby = { ...request, name: site.name }
  else coop.visit(request)
  drag = null
  walkHUD.reset()
  // As with the ride preview, resume a paused local park for service and dispatch.
  if (!speed && !coop.guest) speed = 1
  visitFrame(0)
  sync()
}
function visitFrame(dt) {
  const p = view.walk
  const pass = myPass()
  if (p.standby && !coop.visitPending) {
    const q = p.standby,
      ride = net.byId[q.id]
    const tail = ride && queueEntry(net, ride, q.index)
    if (!tail || !byGate(net, p, tail) || ride.price !== q.price || !active(ride) || !s.open) {
      p.standby = null
      message('Ride or fare changed. Check the back of the queue again.')
    } else if (unavailable(s, { ride, index: q.index }, pass || pocket) !== 'Queue full') {
      p.standby = null
      attempt(() => coop.visit(q))
      sync()
      return
    }
  }
  const guest = p.watch && s.people.find((g) => g.id === p.watch)
  if (p.watch && !guest) {
    stopWatching()
    return message('That guest has left the park')
  }
  const tracking = guest || pass
  let changed = false
  if (pass && pass.visits !== p.visits) {
    const b = net.byId[pass.last]
    if (pass.visits > p.visits && b) {
      if (goods[b.type].thrill) message('Boarded ' + b.name + ' · ' + money(pass.spent - p.spent))
      else {
        sound.play('till')
        walkHUD.purchase(b, pass.spent - p.spent)
      }
    }
    p.visits = pass.visits
    p.spent = pass.spent
    changed = true
  }
  p.own = pass?.id
  if (pass?.queuing || pass?.seated) {
    if (!p.attached) {
      p.trip = p.watch = p.friend = null
      p.attached = pass.target
      sound.play('turnstile')
      p.bob = 0
      walkHUD.reset()
      changed = true
    }
  } else if (p.attached) {
    const id = p.attached
    p.attached = null
    if (pass) {
      p.x = pass.x
      p.z = pass.z
      recoverWalk(p, net)
      const end = net.byId[id]
      const next = net.links[key(...tileOf(p))]?.find((at) => !net.ports[key(...at)])
      if (next) p.yaw = Math.atan2(next[0] - p.x, p.z - next[1])
      p.pitch = 0.06
      if (!view.riding) retraceQueue(p, net)
      if (view.riding && end) message('Back on foot · ' + end.name)
      else if (!end || !active(end) || !s.open) message('Ride closed · You left the line')
      else if (end.price > pass.quote) message('Fare increased · You left the line without paying')
    }
    changed = true
  }
  const seat = tracking?.seated && net.byId[tracking.target] ? tracking.target : null
  if (view.riding !== seat || (seat && view.trainIndex !== (tracking.train || 0))) {
    view.riding = seat
    view.trainIndex = tracking?.train || 0
    view.glance = false
    view.lookYaw = view.lookPitch = 0
    drag = null
    walkHUD.reset()
    changed = true
  }
  if (!seat && (guest || pass?.queuing)) {
    const { x, z, yaw, pitch } = p
    trackVisitor(p, tracking, net, dt, walkHUD.reduced)
    if (x !== p.x || z !== p.z || yaw !== p.yaw || pitch !== p.pitch)
      view.dirty = view.cameraChanged = true
  }
  if (changed) {
    view.dirty = view.cameraChanged = true
    sync()
  }
}
function toggleWalk(guest, focus = view) {
  if (view.riding || coop.visitPending) return
  if (view.walk?.attached) leaveLine()
  if (view.walk && coop.outing.joined) coop.outing.request('leave')
  const next = view.walk ? null : startWalk(s, net, focus, guest)
  if (!view.walk && !next) return message('Connect a footpath to the park entrance first')
  if (next) {
    next.visits = myPass()?.visits || 0
    next.spent = myPass()?.spent || 0
    if (!guest) {
      const same = coop.outing.friends.find(
        (f) => f.pose && !f.pass?.queuing && Math.hypot(f.pose.x - next.x, f.pose.z - next.z) < 0.45,
      )
      if (same) meet(next, net, same)
    }
  }
  view.walk = next
  cameraMotion.cancel()
  view.dirty = view.cameraChanged = true
  follow = null
  drag = null
  pointers.clear()
  panKeys.clear()
  walkHUD.reset()
  $('.minimap').classList.remove('big')
  toast.hidden = true
  close()
}
function enterRide(b, index = 0) {
  cameraMotion.cancel()
  view.trainIndex = index
  close()
  view.riding = b.id
  view.lookYaw = 0
  view.lookPitch = 0
  follow = null
  if (!speed && !coop.guest) speed = 1
  sync()
}
function getGuestLabel(p) {
  let b = net.byId[p.target]
  return p.job
    ? jobs[p.job][0]
    : p.leaving
      ? 'Leaving'
      : p.queuing && b
        ? 'Queue · ' + esc(b.name)
        : p.wait > 0 && b
          ? 'At ' + esc(b.name)
          : b
            ? 'Going to ' + esc(b.name)
            : 'Exploring'
}
const missingQueue = (b) => stations(b).findIndex((st) => !st.repairGate && !st.queueLength)
function stationLabel(st) {
  if (!st.ports?.in) return 'Needs entrance'
  if (!st.ports.out) return 'Needs exit'
  if (st.repairGate) return 'Move gate'
  if (!st.queueLength) return 'Needs queue'
  return 'Needs paths'
}
function buildingLabel(b) {
  if (b.broken) return 'Broken down'
  if (b.testing) return 'Testing'
  if (!b.access) {
    if (!b.ports) return 'Needs paths'
    const all = stations(b)
    const i = Math.max(
      0,
      all.findIndex((st) => !st.connected),
    )
    return (all.length > 1 ? 'Station ' + (i + 1) + ' · ' : '') + stationLabel(all[i])
  }
  return b.open ? 'Open' : 'Closed'
}
const field = (label, html) => '<fieldset><legend>' + label + '</legend>' + html + '</fieldset>'
const toggle = (action, text, on = false, tip = '') => button(action, text, on ? 'on' : '', tip)
const buttons = (values, value, act) =>
  bar(...values.map(([id, name, tip]) => toggle(act + ':' + id, name, id === value, tip)))
const panels = windows({
  button,
  bar,
  toggle,
  buttons,
  field,
  row,
  head,
  inset,
  hint,
  list,
  meter,
  imageFor,
  esc,
  icon,
})
const config = {
  name: 'Willow Park',
  map: 'free',
  cash: 12000,
  days: 90,
  goal: 'attendance',
  target: 350,
  research: true,
}
const ad = { kind: 'poster', days: 7, target: 0 }
let census = 'thought',
  radius = 6,
  sort = 'status'
const spriteCache = {}
function diagram(type) {
  if (spriteCache[type]) return spriteCache[type]
  let img = document.createElement('canvas')
  img.width = 36
  img.height = 23
  let g = img.getContext('2d'),
    pts = []
  for (let i = 0; i <= 30; i++) {
    let f = i / 30,
      x = 3 + i,
      y = 12
    if (type === 'left' || type === 'right') {
      x = 18 + (type === 'left' ? -1 : 1) * 14 * (1 - Math.cos((f * PI) / 2))
      y = 20 - 16 * Math.sin((f * PI) / 2)
    }
    if (type === 'rail') {
      x = 18
      y = 20 - 17 * f
    }
    if (type === 'loop') {
      x += Math.sin(f * PI * 2) * 13
      y = 19 - (1 - Math.cos(f * PI * 2)) * 8
    }
    if (type.startsWith('s')) y = 11 - Number(type.slice(1)) * (f - 0.5) * 8
    if (type.startsWith('b')) {
      x = 6 + f * 24
      y = 11 + Number(type.slice(1)) * (f - 0.5) * 12
    }
    pts.push([Math.round(x), Math.round(y)])
  }
  let side = ['left', 'rail', 'right'].includes(type)
  for (let i = 0; i < pts.length; i++) {
    let [x, y] = pts[i]
    if (type === 'loop') {
      g.fillStyle = '#202027'
      g.fillRect(x - 1, y - 1, 3, 3)
      continue
    }
    let t = side ? (type === 'rail' ? 0 : ((i * PI) / 60) * (type === 'left' ? -1 : 1)) : PI / 2
    let a = Math.round(3 * Math.cos(t)),
      b = -Math.round(3 * Math.sin(t))
    if (type.startsWith('b')) {
      a = 0
      b = -1
    }
    if (i % 5 === 0) {
      g.fillStyle = '#624632'
      for (let d = -4; d <= 4; d++)
        g.fillRect(x + Math.round((a * d) / 3), y + Math.round((b * d) / 3), 2, 2)
    }
    for (let j of [-1, 1]) {
      g.fillStyle = '#25202c'
      g.fillRect(x + a * j - 1, y + b * j - 1, 3, 3)
      g.fillStyle = '#eb4032'
      g.fillRect(x + a * j, y + b * j - 1, 2, 2)
    }
  }
  if (type === 'loop')
    for (let [x, y] of pts) {
      g.fillStyle = '#ec3426'
      g.fillRect(x, y - 1, 1, 2)
    }
  return (spriteCache[type] = '<img alt="" width="36" height="23" src="' + img.toDataURL() + '">')
}
function catalogue() {
  let filters = [
    ['all', 'All'],
    ['coaster', 'Coasters'],
    ['gentle', 'Gentle'],
    ['water', 'Water'],
    ['thrill', 'Thrill'],
  ]
  let title = tool === 'rides' ? 'New attraction' : tool === 'shops' ? 'Shops and facilities' : 'Scenery'
  let group = (g) =>
    families[g.id]?.group ||
    (['junior', 'rocket'].includes(g.id) ? 'coaster' : g.thrill <= 4 ? 'gentle' : 'thrill')
  let objects = Object.values(goods).filter(
    (g) => g.group === panel && (tab === 'all' || group(g) === tab),
  )
  if (panel === 'rides')
    objects.splice(
      tab === 'all' ? 1 : 0,
      0,
      ...['timber', 'flume', 'railway']
        .filter((id) => tab === 'all' || families[id].group === tab)
        .map((id) => ({ ...families[id], id })),
    )
  const saved = loadTracks()
  if (panel === 'rides' && saved.length) filters.push(['saved', 'Saved'])
  if (tab === 'saved')
    return {
      title: 'Saved track layouts',
      html:
        buttons(filters, tab, 'tab') +
        list(
          saved.map((t, i) =>
            button(
              'layout:' + i,
              '<span>' + esc(t.name) + '</span><small>' + money(design(t).cost) + '</small>',
              'full',
            ),
          ),
        ),
    }
  const html =
    (panel === 'rides' ? buttons(filters, tab, 'tab') : '') +
    '<div class="gallery">' +
    objects
      .map((g) =>
        button(
          (available(s, g.id) ? 'pick:' : 'locked:') + g.id,
          imageFor(g.id) +
            '<span>' +
            g.name +
            '</span>' +
            (available(s, g.id) ? '' : '<em>Research</em>'),
          available(s, g.id) ? 'tile' : 'tile locked',
          g.id === 'custom' ? 'Build a steel coaster piece by piece' : g.name + ' · ' + money(g.cost),
        ),
      )
      .join('') +
    '</div>' +
    '<div class="catalognote inset"></div>'
  return { title, html, first: objects[0].id }
}
function hoverTile(type) {
  let note = $('.catalognote'),
    g = families[type] || goods[type]
  if (!g || !note) return
  if (families[type]) {
    note.innerHTML = '<b>' + g.name + '</b> from ' + money(g.cost) + '<br>' + g.notes
    return
  }
  note.innerHTML =
    '<b>' +
    g.name +
    '</b> ' +
    (g.id === 'custom' ? 'from ' : '') +
    money(g.cost) +
    '<br>' +
    (g.id === 'custom'
      ? 'Place a station and construct track sections.'
      : g.w +
        ' × ' +
        g.d +
        ' tiles' +
        (g.thrill ? ' · ' + g.seats + ' seats · Thrill ' + g.thrill + '/10' : ''))
}
function focusPaths(ride, index) {
  gateIndex = index
  const st = stations(ride)[index]
  const gate = st.ports.in
  item = gate && !st.queueLength ? 'queue' : 'path'
  const deck = gate && s.decks?.[key(...gate)]
  view.cut = !!deck && deck.low < ground(s, ...gate).h
  dig = stepPath = view.cut
  pathRise = 0
  cursor = null
  if (stepPath && item === 'queue') {
    pathDir = gate[2]
    cursor = { x: gate[0], z: gate[1], h: deck.low, count: 0 }
  }
  center(gate ? { x: gate[0], z: gate[1] } : st)
  clearGuide()
  sync()
}
function accessControls(ride) {
  const all = stations(ride)
  if (gateIndex >= all.length) gateIndex = 0
  const st = all[gateIndex]
  const gate = st.ports.in
  if (!stepPath && item === 'queue' && gate && !st.queueLength) {
    const choices = near(...gate).filter(
      ([x, z]) => height(s, x, z) === pathY(s, ...gate) && !checkBuild(s, net, item, x, z, 0),
    )
    highlight(view, choices, true)
  }
  const length = st.queueLength || 0
  const status = st.connected
    ? ride.access
      ? 'Queue and exit connected.'
      : 'Connected. Select the next unfinished station.'
    : st.stationError || stationLabel(st)
  return field(
    all.length === 1 ? 'Ride access' : 'Station ' + (gateIndex + 1) + ' of ' + all.length,
    (all.length > 1
      ? buttons(
          all.map((stop, i) => [i, (stop.connected ? '✓ ' : '') + (i + 1)]),
          gateIndex,
          'pathsAt',
        )
      : '') +
      row('Queue path', length + (length === 1 ? ' tile' : ' tiles')) +
      inset(esc(status)) +
      (length && !st.connected && item === 'queue' && st.ports.out
        ? bar(button('regularpath', 'Switch to regular path', 'good'))
        : '') +
      bar(
        button('gateset', 'Edit gates'),
        button('operations', 'Ride controls', ride.access ? 'good' : ''),
      ),
  )
}
function pathControls() {
  let options = Object.values(goods).filter((g) => g.group === panel)
  let palette =
    '<div class="samples">' +
    options
      .map((g) => toggle('pick:' + g.id, imageFor(g.id), item === g.id, g.name + ' · ' + money(g.cost)))
      .join('') +
    '</div>'
  let html = field(
    panel === 'terrain' ? 'Landscape' : 'Surface',
    palette + row(goods[item].name, money(goods[item].cost) + ' per tile'),
  )
  if (panel === 'terrain') {
    return (
      html +
      field('Brush size', meter('brush', 'Area', brushSize + ' × ' + brushSize)) +
      bar(toggle('terrace', 'Drag to shape', terrace), button('undo', 'Undo')) +
      hint(
        terrace
          ? 'Drag up or down on the map to change the land height.'
          : 'Click or drag to apply. Hold Shift to pan.',
      )
    )
  }
  if (selected) html = accessControls(selected) + html
  if (item === 'queue')
    html += hint(
      'Lay at least one tile beside the green entrance. Connect the end of the queue and the red exit to regular paths.',
    )
  html += buttons(
    [
      [false, 'Paint tiles'],
      [true, 'Build forward'],
    ],
    stepPath,
    'pathmode',
  )
  if (stepPath) {
    html +=
      tunnelControls() +
      field(
        'Direction',
        buttons(
          directions.map((n, i) => [i, n]),
          pathDir,
          'pathdir',
        ),
      ) +
      field(
        'Gradient',
        buttons(
          [
            [-1, 'Down'],
            [0, 'Level'],
            [1, 'Up'],
          ],
          pathRise,
          'pathrise',
        ),
      )
    if (cursor) {
      let section = showSection()
      html +=
        inset(section.error || 'Next height ' + (section.h * 0.38).toFixed(2) + ' m') +
        bar(button('undo', 'Back'), button('extend', 'Build ' + money(section.cost), 'good'))
    } else html += hint('Start on an existing path or click clear ground to lay the first tile.')
  } else
    html +=
      hint('Drag to lay a route. Build forward to add ramps or bridges.') + bar(button('undo', 'Undo'))
  return html
}
function focusBrake(index) {
  const sites = design(s.draft).sites
  if (!sites.length) throw Error('No level straight sections')
  brakeSite = (index + sites.length) % sites.length
  view.cut = sites[brakeSite].h < 0
  center(sites[brakeSite])
  sync()
  render()
}
function draftLimit(d, t) {
  return trainLimit({ blueprint: d, blocks: t.blocks, cars: d.previous?.cars, metrics: report(t) })
}
function brakeControls(track) {
  const site = track.sites[brakeSite]
  const next = replaceBrake(s.draft, site),
    after = design(next)
  const price = after.cost - track.cost,
    removing = site.kind === 'block'
  drawDraft(view, s.draft, null, false, false, brakeSite)
  return (
    field(
      'Block brakes',
      row('Track section', site.index + 1 + ' · ' + site.h + ' m') +
        bar(button('brakesite:-1', '‹ Previous'), button('brakesite:1', 'Next ›')) +
        row('Sections', track.blocks.length + ' → ' + after.blocks.length) +
        row('Train limit', draftLimit(s.draft, track) + ' → ' + draftLimit(next, after)) +
        bar(
          button(
            'changebrake',
            (removing ? 'Remove · refund ' : 'Fit brake · ') + money(Math.abs(price)),
            removing ? 'bad' : 'good',
          ),
        ),
    ) +
    hint(
      'Click a marked straight or cycle through them. Keep at least one train length between signals.',
    ) +
    bar(toggle('cut', 'Cutaway', view.cut), button('endbrakes', 'Done'))
  )
}
function trackControls() {
  if (!s.draft) {
    if (layout)
      return (
        head(esc(layout.name)) +
        row('Layout cost', money(design(layout).cost)) +
        hint('Click the map to place the track, then finish it or edit sections with Back.') +
        bar(
          button('rotate', 'Face ' + directions[rotation] + ' (R)'),
          button('catalog', 'Ride selection'),
        )
      )
    return (
      field(
        'Station platform',
        meter('size', 'Length', stationSize + ' tiles') +
          meter('depth', 'Platform', stationDepth ? stationDepth + ' m down' : 'Surface') +
          row('Cost', money(stationCost(family, stationSize, stationDepth))) +
          bar(button('rotate', icon('right', 20) + ' Face ' + directions[rotation] + ' (R)')),
      ) +
      inset(
        stationDepth
          ? 'Click to excavate a station hall. Leave room beside it for two lifts.'
          : 'Click level land to place the station. Leave room for two gates along its sides.',
      ) +
      field(
        'Ready to build',
        bar(
          button(
            'template',
            imageFor(family) +
              '<span>' +
              families[family].preset +
              '<br>' +
              money(design(template(family)).cost) +
              '</span>',
            'preset',
          ),
        ),
      ) +
      (family === 'railway' ? bar(button('cavern', 'Cavern Express · 2 stations', 'good')) : '') +
      bar(button('junction', 'Junction Line · 3 trains')) +
      bar(button('land', 'Find open land'), button('catalog', 'Ride selection'))
    )
  }
  let track = design(s.draft),
    end = track.end
  let summary = row('Built ' + money(track.cost), s.draft.pieces.length + ' sections')
  if (track.closed) {
    if (brakeSite >= 0 && track.sites[brakeSite]) return brakeControls(track)
    drawDraft(view, s.draft, null, false)
    let stats = report(track)
    return (
      inset('Circuit complete') +
      summary +
      row(
        'Signals',
        track.blocks.length + ' sections · ' + track.blocks.filter((m) => m.brake).length + ' brakes',
      ) +
      row('Length', stats.length.toFixed(1) + ' m') +
      row('Highest drop', stats.drop.toFixed(1) + ' m') +
      (track.sites.length
        ? bar(button('editbrakes', 'Edit block brakes · ' + draftLimit(s.draft, track) + ' train limit'))
        : '') +
      bar(
        button('undo', 'Back'),
        button('finish', s.draft.previous ? 'Finish changes' : 'Place gates', 'good'),
      )
    )
  }
  if (proposal) {
    let t = design(proposal)
    drawDraft(view, proposal, null, false)
    return (
      inset('Proposed return to the station') +
      row('Additional pieces', proposal.pieces.length - s.draft.pieces.length) +
      bar(button('undo', 'Cancel'), button('accept', 'Build ' + money(t.cost - track.cost), 'good'))
    )
  }
  if (s.draft.pieces.length >= 320) {
    drawDraft(view, s.draft, null, false)
    return (
      inset('Track limit reached. Remove a section to edit this design.') +
      summary +
      bar(button('undo', 'Back'), button('canceltrack', 'Remove design', 'bad'))
    )
  }
  let next = advance(s, net, s.draft, nextPiece())
  drawDraft(view, s.draft, next, true)
  let normal = ['left', 'right', 'rail'].includes(piece.kind)
  let html = field(
    'Track direction',
    buttons(
      ['left', 'rail', 'right'].map((id) => [id, diagram(id), sections[id][0]]),
      piece.kind,
      'piece',
    ) +
      (isBend(piece)
        ? buttons(
            [
              [1, 'Tight'],
              [2, 'Medium'],
              [3, 'Wide'],
            ],
            piece.radius,
            'radius',
          )
        : ''),
  )
  if (normal) {
    let slopes = isBend(piece) || family === 'railway' ? [-1, 0, 1] : [-2, -1, 0, 1, 2]
    html += field(
      'Slope',
      buttons(
        slopes.map((i) => [
          i,
          diagram('s' + i),
          ['Steep down', 'Down', 'Level', 'Up', 'Steep up'][i + 2],
        ]),
        piece.slope,
        'slope',
      ) +
        (family === 'railway'
          ? ''
          : bar(
              toggle(
                'chain',
                (piece.chain ? '✓ ' : '') + 'Chain lift',
                piece.chain,
                'Lift the train up the incline',
              ),
            )),
    )
    if (['custom', 'timber'].includes(family))
      html += field(
        'Banking',
        buttons(
          [
            [-1, diagram('b-1'), 'Bank left'],
            [0, diagram('b0'), 'Upright'],
            [1, diagram('b1'), 'Bank right'],
          ],
          piece.roll,
          'bank',
        ),
      )
  }
  if (family !== 'flume')
    html += field(
      'Special sections',
      buttons(
        [
          ['brake', 'Brakes'],
          ['boost', 'Launch'],
          ['loop', diagram('loop') + ' Loop'],
        ].slice(0, family === 'custom' ? 3 : 1),
        piece.kind,
        'piece',
      ),
    )
  html += bar(
    toggle('piece:block', 'Block brake', piece.kind === 'block'),
    button('blockshelp', track.blocks.length + ' sections ?'),
  )
  if (piece.kind === 'block')
    html += hint(
      'Holds a train until the next section is clear. Leave at least one train length between signals.',
    )
  html += tunnelControls(track)
  if (piece.kind === 'station')
    html += hint(
      end.h < 0
        ? 'Underground station at ' + -end.h + ' m depth with two lifts.'
        : 'Surface platform · ' + s.draft.size + ' tiles',
    )
  let dx = track.start.x - end.x,
    dz = track.start.z - end.z
  html += row(
    directions[end.dir] + ' · ' + end.h + ' m',
    'Station ' + Math.abs(dx) + (dx < 0 ? 'W' : 'E') + ' ' + Math.abs(dz) + (dz < 0 ? 'N' : 'S'),
  )
  if (next.error) html += '<div class="warning">' + esc(next.error) + '</div>'
  html +=
    bar(
      button('undo', 'Back'),
      button(
        'lay',
        icon('spanner', 20) + 'Build ' + money(next.cost),
        'good',
        'Construct next section (Enter)',
      ),
    ) +
    bar(button('route', 'Return to station'), button('locate', 'Locate')) +
    summary +
    bar(button('canceltrack', 'Remove design', 'bad'), button('close', 'Keep draft'))
  return html
}
function tunnelControls(track) {
  return bar(
    toggle('dig', 'Tunnel', dig),
    toggle('cut', 'Cutaway', view.cut),
    track
      ? toggle('piece:station', 'Station ' + (track.stops.length + 2), piece.kind === 'station')
      : '',
  )
}
function nextPiece() {
  return { ...piece, dig: piece.kind !== 'station' && (dig || design(s.draft).end.h < 0) }
}
function gateControls(b) {
  const all = stations(b)
  if (gateIndex >= all.length) gateIndex = 0
  showGates()
  let html =
    (all.length > 1
      ? field(
          'Station ' + (gateIndex + 1) + ' of ' + all.length,
          buttons(
            all.map((st, i) => [i, (st.ports.in && st.ports.out ? '✓ ' : '') + (i + 1)]),
            gateIndex,
            'gstation',
          ),
        )
      : '') +
    bar(
      ...['in', 'out'].map((id) =>
        toggle(
          'gate:' + id,
          (all[gateIndex].ports?.[id] ? '✓ ' : '') + (id === 'in' ? 'Entrance' : 'Exit'),
          gateMode === id,
        ),
      ),
    )
  if (stationHeight(b, gateIndex) < 0)
    html +=
      bar(toggle('cut', 'Cutaway', view.cut)) +
      hint(
        'Platform ' +
          -stationHeight(b, gateIndex) +
          ' m below ground. Choose a surface tile for a lift or a level tunnel path beside the platform.',
      )
  html += inset(
    'Click a highlighted tile ' +
      (b.blueprint || b.type === 'rocket' || b.type === 'junior'
        ? 'beside the station'
        : 'beside the ride') +
      ' for the ' +
      (gateMode === 'in' ? 'entrance.' : 'exit.'),
  )
  html += hint(
    'Leave room for at least one Queue path tile beside the green entrance. The red exit needs a regular path.',
  )
  if (all.some((st) => st.repairGate || !st.queueLength)) {
    html += bar(button('autogates', 'Auto-place gates & queue'))
    if (s.mode !== 'free')
      html += hint(money(goods.queue.cost) + ' per new queue tile, up to one per station.')
  }
  return html + bar(button('operations', 'Ride controls'), button('ridepaths', 'Footpaths'))
}
function newRideControls(b) {
  let g = goods[b.type],
    train = view.trains.find((t) => t.b === b),
    thrill = b.metrics?.thrill ?? g.thrill
  let state = buildingLabel(b)
  let html = buttons(
    [
      ['summary', 'Ride'],
      ['ops', 'Operations'],
      ['sales', 'Income'],
      ['paint', 'Colour'],
    ],
    rideTab,
    'rideTab',
  )
  html +=
    '<div class="ridehead">' +
    imageFor(b.blueprint ? familyOf(b) : b.type) +
    '<div><b>' +
    (rideName(b) || g.name) +
    '</b><p class="signal ' +
    (b.testing ? 'testing' : active(b) ? 'open' : '') +
    '">' +
    state +
    '</p></div></div>'
  if (rideTab === 'summary') {
    if (b.stops?.length || b.blueprint?.depth) {
      html += field(
        'Stations · ' +
          (count(b) > 1
            ? count(b) + ' trains'
            : b.running
              ? 'En route to ' + ((((b.dock || 0) + 1) % stations(b).length) + 1)
              : 'At ' + ((b.dock || 0) + 1)),
        stations(b)
          .map((st, i) =>
            bar(
              button(
                'visitstop:' + i,
                'Station ' +
                  (i + 1) +
                  ' · ' +
                  (stationHeight(b, i) < 0 ? -stationHeight(b, i) + ' m down · ' : '') +
                  (st.connected ? (st.lineCount || 0) + ' waiting' : stationLabel(st)),
              ),
            ),
          )
          .join(''),
      )
    }
    if (!b.access) html += hint(esc(g.thrill ? b.accessError : 'Connect this shop to a footpath.'))
    if (b.ports) {
      const needsGates = stations(b).some((st) => st.repairGate)
      const needsQueue = missingQueue(b) >= 0
      html += bar(
        button('gateset', needsGates ? 'Place gates' : 'Edit gates', needsGates ? 'good' : ''),
        button(
          'ridepaths',
          needsQueue ? 'Build queue' : 'Footpaths',
          !needsGates && !b.access ? 'good' : '',
        ),
      )
    }
    if (b.blueprint)
      html += bar(button('edittrack', 'Edit track'), button('savelayout', 'Save track layout'))
    if (g.thrill)
      html += bar(
        toggle('status:closed', 'Closed', !b.open && !b.testing),
        toggle('status:test', 'Test', b.testing),
        toggle('status:open', 'Open', b.open),
      )
    else html += bar(button('toggle', b.open ? 'Close shop' : 'Open shop'))
    if (b.testing) html += hint('Test run in progress' + (speed ? '...' : ' (paused)'))
    if (g.thrill && (active(b) || b.testing))
      html += bar(button('ride', train ? 'Ride in front' : 'Take a ride', 'good'))
    if (train && markers(b).length > 1)
      html += bar(
        button('rideTab:blocks', 'Block signals · ' + count(b) + (count(b) > 1 ? ' trains' : ' train')),
      )
    html += row('Occupancy', visitors(s, b) + ' / ' + capacity(b, g))
    if (g.thrill)
      html +=
        row('Queue', (b.waiting || 0) + ' / ' + (b.queueLimit || 0) + ' waiting') +
        row('Last wait', b.lastWait ? Math.round(b.lastWait) + ' s' : '—')
    html += bar(button('attractions', 'All attractions'), button('sell', 'Demolish', 'bad'))
  } else if (rideTab === 'blocks') html += panels.blockBoard(s, b)
  else if (rideTab === 'ops') {
    if (g.thrill) {
      const track = rideMusic(b)
      html += field(
        'Ride music',
        buttons(musicChoices.slice(0, 2), track, 'rideMusic') +
          buttons(musicChoices.slice(2), track, 'rideMusic') +
          (!sound.enabled || !sound.musicEnabled ? hint('Muted in your park menu.') : ''),
      )
      html += panels.operations(b, train)
    } else
      html +=
        row('Supply cost per sale', money(Math.max(0, stockCost(b) - Number(benefit(s, 'kitchen'))))) +
        row('Seats', g.seats) +
        row('Visit time', g.time + ' s')
  } else if (rideTab === 'sales') {
    html +=
      meter('price', g.thrill ? 'Ticket' : 'Price', money(b.price)) +
      row('Customers', b.rides) +
      row('Revenue', money(b.income)) +
      (!g.thrill
        ? row('Stock costs', money(b.supplies || 0)) +
          row('Gross profit', money(b.income - (b.supplies || 0)))
        : '') +
      row('Monthly upkeep', money(monthlyUpkeep(b)))
  } else {
    html += rename(b.name)
    if (g.thrill)
      html +=
        '<div class="row">Ride colour<input aria-label="Paint" type="color" id="paint" value="' +
        b.color +
        '"></div>'
    if (train)
      html +=
        '<div class="row">Vehicle colour<input aria-label="Vehicle colour" type="color" id="carpaint" value="' +
        (b.carColor ||
          { flume: '#ee5124', timber: '#067698', railway: '#c12823' }[familyOf(b)] ||
          (b.type === 'rocket' ? '#ffb600' : '#ff6439')) +
        '"></div>'
  }
  return html
}
// Statistics tick while the window is open. Reuse controls so a refresh
// between pointer-down and pointer-up cannot swallow the click.
function refreshStats(root, html) {
  const temp = document.createElement('template')
  temp.innerHTML = html
  const reconcile = (a, b) => {
    if (
      a.nodeType !== b.nodeType ||
      a.nodeName !== b.nodeName ||
      (a.nodeType === 1 && a.dataset.act !== b.dataset.act)
    ) {
      a.replaceWith(b.cloneNode(true))
      return
    }
    if (a.nodeType === 3) {
      if (a.data !== b.data) a.data = b.data
      return
    }
    if (a.nodeType === 1) {
      for (const attr of [...a.attributes]) if (!b.hasAttribute(attr.name)) a.removeAttribute(attr.name)
      for (const attr of b.attributes)
        if (a.getAttribute(attr.name) !== attr.value) a.setAttribute(attr.name, attr.value)
    }
    children(a, b)
  }
  function children(a, b) {
    const old = [...a.childNodes]
    ;[...b.childNodes].forEach((el, i) =>
      old[i] ? reconcile(old[i], el) : a.append(el.cloneNode(true)),
    )
    for (const el of old.slice(b.childNodes.length)) el.remove()
  }
  children(root, temp.content)
}
function render(refresh = false) {
  if (!panel) return
  let title = tools[panel] || '',
    html = '',
    b = selected,
    first
  popup.dataset.panel = panel
  popup.classList.toggle('browser', !item && ['rides', 'shops', 'scenery'].includes(panel))
  if (panel === 'coop') {
    title = 'Multiplayer'
    html = lobby(coop, { esc, field, bar, button, hint, inset, row, walking: !!view.walk })
  } else if (panel === 'library') {
    title = 'Saved parks'
    html = library()
  } else if (panel === 'confirmSlot') {
    title = 'Confirm save'
    html =
      inset('Replace the park in slot ' + pendingSlot + ' with ' + esc(s.name) + '?') +
      bar(button('library', 'Cancel'), button('overwrite', 'Replace', 'bad'))
  } else if (panel === 'research') {
    title = 'Research workshop'
    html = panels.lab(s)
  } else if (panel === 'promotion') {
    title = 'Marketing'
    html = panels.marketing(s, net, ad)
  } else if (panel === 'scenario') {
    title = 'Create a scenario'
    html = panels.scenario(config)
  } else if (panel === 'census') {
    title = 'Guest survey'
    html = panels.summary(s, census)
  } else if (panel === 'patrol') {
    title = 'Patrol area'
    html =
      inset(esc(b.name) + ' · ' + jobs[b.job][0]) +
      hint('Click the map to set the center of this patrol. The area must include a connected path.') +
      field(
        'Patrol size',
        buttons(
          [
            [3, '7 × 7'],
            [6, '13 × 13'],
            [10, '21 × 21'],
          ],
          radius,
          'radiuspatrol',
        ),
      ) +
      bar(button('unassign', 'Entire park'), button('person:' + b.id, 'Back'))
  } else if (panel === 'gates') {
    title = 'Ride gates · ' + b.name
    html = gateControls(b)
  } else if (panel === 'views') {
    title = 'View options'
    html =
      field(
        'Camera (V)',
        buttons(
          [
            [false, 'Isometric'],
            [true, 'Perspective'],
          ],
          view.perspective,
          'camera',
        ),
      ) +
      field(
        'Park lighting (L)',
        buttons(
          skies.map((sky, i) => [i, sky.name]),
          view.lighting,
          'lighting',
        ),
      ) +
      bar(button('walk', 'Walk as a guest (X)', 'good')) +
      field(
        'Art style',
        buttons(
          [
            ['fine', 'Fine pixels', 'Small pixels and stepped paint colours in both views'],
            ['classic', 'Classic', 'Crisp outlines and rich colour at display resolution'],
            ['smooth', 'Smooth', 'Continuous shades and soft edges'],
            ['pixel', 'Pixels', 'Large pixels and 256 colours, overhead too on phones'],
          ],
          view.finish,
          'artstyle',
        ),
      ) +
      field(
        'Performance',
        buttons(
          [
            ['auto', 'Auto', 'Adjust detail to keep the park moving smoothly'],
            ['full', 'Full detail', 'Full shadows, reflections and antialiasing'],
            ['fast', 'Fast', 'Lighter effects and simpler distant models'],
          ],
          view.budget.mode,
          'detail',
        ),
      ) +
      bar(toggle('cashlabels', 'Show ride income and costs', cashLabels.enabled)) +
      bar(toggle('cut', 'Underground cutaway (U)', view.cut)) +
      bar(
        toggle('grid', 'Show grid', gridLock),
        view.budget.mode === 'fast' ? '' : toggle('reflections', 'Water reflections', view.reflections),
      ) +
      bar(button('home', 'Reset view'), button('map', 'Park map')) +
      bar(button('help', 'Keyboard controls'))
  } else if (panel === 'canceltrack') {
    title = 'Remove unfinished track?'
    html =
      inset('The full cost of ' + money(design(s.draft).cost) + ' will be returned.') +
      bar(button('resume', 'Keep building'), button('discard', 'Remove', 'bad'))
  } else if (['terrain', 'paths'].includes(panel)) {
    title = panel === 'paths' ? 'Footpaths' + (b ? ' · ' + b.name : '') : 'Land and water'
    html = pathControls()
  } else if (['rides', 'shops', 'scenery'].includes(panel)) {
    if (item === 'custom') {
      title = families[family].name + ' construction'
      html = trackControls()
    } else if (item) {
      let g = goods[item]
      title = g.name
      html =
        '<div class="ridehead">' +
        imageFor(item) +
        '<div>' +
        g.w +
        ' × ' +
        g.d +
        ' tiles<br>' +
        money(g.cost) +
        '</div></div>' +
        hint(
          g.thrill
            ? 'Leave room for an entrance, an exit and at least one Queue path tile.'
            : g.time
              ? 'Build beside a connected path.'
              : 'Click a free tile to place.',
        ) +
        bar(button('rotate', icon('right', 18) + ' Rotate (R)'), button('undo', 'Undo')) +
        bar(g.thrill ? button('land', 'Find open land') : '', button('catalog', 'Choose another'))
    } else ({ title, html, first } = catalogue())
  } else if (panel === 'remove') {
    html =
      hint('Click a structure, path or decoration to remove it for a partial refund.') +
      bar(button('undo', 'Undo'), button('close', 'Done', 'good'))
  } else if (panel === 'menu') {
    title = 'Park menu'
    html = list([
      bar(button('walk', icon('walk', 20) + ' Walk as a guest (X)', 'good')),
      button('overview', 'Park information', 'full'),
      button('attractions', 'Rides & shops', 'full'),
      bar(button('finance', 'Finances'), button('promotion', 'Marketing')),
      bar(button('research', 'Research'), button('census', 'Guest survey')),
      bar(button('events', 'Park news'), button('coop', 'Multiplayer (P)', 'good')),
    ])
    html +=
      bar(button('save', 'Save park', 'good'), button('load', 'Load park')) +
      bar(button('library', 'Saved parks and autosave')) +
      bar(button('export', 'Export file'), button('import', 'Import file')) +
      bar(button('new', 'New park'), button('help', 'Controls')) +
      bar(button('views', 'View options'), button('lighting', 'Lighting (L)')) +
      bar(
        button('sound', 'Sound ' + (sound.enabled ? 'on' : 'off')),
        button('music', 'Ride music ' + (sound.musicEnabled ? 'on' : 'off')),
        button('home', 'Reset view'),
      ) +
      meter('rideVolume', 'Ride effects', sound.rideVolume + '%') +
      hint('Version ' + __PARK_VERSION__)
  } else if (panel === 'help') {
    title = 'Controls'
    html =
      row('Pan', 'Right drag or WASD') +
      row('Orbit', 'Alt + drag or middle drag') +
      row('Rotate view', 'Q / E') +
      row('Zoom', 'Scroll or + / -') +
      row('Reset camera', 'Home') +
      row('Switch projection', 'V') +
      row('Walk as a guest', 'X') +
      row('Mouse look / Hide walk controls', 'C / H') +
      row('Cycle park lighting', 'L') +
      row('Select tool', '1 to 8') +
      row('Rotate object', 'R') +
      row('Build next section', 'Enter') +
      row('Remove last section', 'Backspace') +
      row('Research / finances / guests', 'J / F / G') +
      row('Cutaway / Multiplayer', 'U / P') +
      row('Pause / resume', 'Space') +
      row('Cancel', 'Esc') +
      row('Undo build', 'Ctrl + Z') +
      hint(
        'On foot, use WASD to walk, drag to look, Shift to run and M for the guide. E joins a queue or buys from a nearby food stand. Pay when you board. Press F to follow a guest or stop following. Start a fresh visit at the park entrance.',
      ) +
      bar(button('menu', 'Back'))
  } else if (panel === 'new') {
    title = 'New park'
    html =
      hint('Starting a new park replaces the current session. Your saved park stays available.') +
      bar(button('scenario', 'Create your own scenario', 'good')) +
      Object.entries(scenarios)
        .map(([id, [name, desc]]) => button('start:' + id, name, 'full') + hint(desc))
        .join('') +
      bar(button('menu', 'Back'))
  } else if (panel === 'overview') {
    title = 'Park information'
    html =
      rename(s.name) +
      bar(button('gates', s.open ? 'Close park' : 'Open park', s.open ? '' : 'good')) +
      meter('fee', 'Entry fee', money(s.fee)) +
      inset(
        (s.goal > 0 ? 'Goal completed! ' : s.goal < 0 ? 'Deadline passed. ' : '') +
          (goalText(s) || scenarios[s.mode][1]),
      )
    html +=
      (s.challenge
        ? row('Progress', score(s) + ' / ' + s.challenge.target) +
          row('Time left', Math.max(0, Math.ceil(s.challenge.days - s.time / DAY)) + ' days')
        : '') +
      row('Park rating', s.rating.toFixed(1) + ' / 5') +
      row('Guests', s.guests) +
      row('Open attractions', net.places.length) +
      row('Litter', s.litter.length) +
      row('Total sales', money(s.sales)) +
      bar(button('attractions', 'Rides & shops'), button('finance', 'Finances'))
  } else if (panel === 'events') {
    title = 'Park news'
    html =
      inset(dateOf(s).label + ' · ' + weather(s).temp + '°F') +
      hint(s.log.length ? 'Recent events' : 'No alerts. Your park is ready to explore.')
    html +=
      s.log
        .map((l) => '<div>' + esc(l.message) + '<br><small>' + esc(l.when) + '</small></div>')
        .join('') + bar(button('overview', 'Park goals'))
  } else if (panel === 'finance') {
    title = 'Finances'
    html = inset(
      row('Cash', s.mode === 'free' ? 'Unlimited' : money(s.cash)) +
        row('Today', money(s.today)) +
        row('Yesterday', money(s.yesterday)),
    )
    html +=
      head('Lifetime accounts') +
      row('Admissions', money(s.revenue.gates)) +
      row('Ride tickets', money(s.revenue.rides)) +
      row('Shop sales', money(s.revenue.shops)) +
      row('Expenses', money(s.expenses))
    html +=
      head('Monthly costs') +
      row('Wages', money(wages(s))) +
      row('Upkeep', money(upkeep(s))) +
      row('Loan interest', money(s.debt * 0.015))
    if (s.mode !== 'free')
      html +=
        row('Bank loan', money(s.debt)) +
        bar(button('borrow', 'Borrow $1,000'), button('repay', 'Repay $1,000'))
    html +=
      row('Daily research', money(funding[s.lab.budget])) +
      bar(button('research', 'Research'), button('promotion', 'Marketing')) +
      bar(button('records', 'Daily records'))
  } else if (panel === 'records') {
    title = 'Daily records'
    html =
      inset('Last 30 days · ' + esc(s.name)) +
      bar(button('finance', 'Finances'), button('guests', 'Guests'))
    if (!s.history.length) html += hint('The first report arrives at the end of today.')
    else {
      html +=
        '<canvas width="300" height="108" id="history" aria-label="Daily park attendance"></canvas>'
      html += '<div class="record"><span>Date</span><span>Guests</span><span>Net cash</span></div>'
      html += s.history
        .slice()
        .reverse()
        .map(
          (r) =>
            '<div class="record"><span>' +
            dateOf({ ...s, time: s.time - (dateOf(s).day - r.day + 1) * DAY }).label.split(',')[0] +
            '</span><span>' +
            r.attendance +
            '</span><span>' +
            money(r.profit) +
            '</span></div>',
        )
        .join('')
    }
  } else if (panel === 'attractions') {
    title = 'Rides & shops'
    let places = s.objects.filter((b) => goods[b.type].time)
    if (sort !== 'status') places.sort((a, b) => (b[sort] || 0) - (a[sort] || 0))
    html =
      buttons(
        [
          ['status', 'Status'],
          ['waiting', 'Queue'],
          ['rides', 'Guests'],
          ['income', 'Revenue'],
        ],
        sort,
        'sort',
      ) +
      list(
        places.map((b) =>
          button(
            'find:' + b.id,
            '<span>' +
              esc(b.name) +
              '</span><small>' +
              (sort === 'status'
                ? buildingLabel(b)
                : sort === 'income'
                  ? money(b.income)
                  : sort === 'waiting'
                    ? (b.waiting || 0) + ' waiting'
                    : b.rides) +
              '</small>',
            'full',
          ),
        ),
      )
    if (!net.places.length)
      html += hint('Connect a ride’s queue and exit to footpaths, or open a shop by a path.')
    html += bar(button('tool:rides', 'Build rides'), button('tool:shops', 'Build shops'))
  } else if (panel === 'building') {
    title = b.name
    html = newRideControls(b)
  } else if (panel === 'sell') {
    title = 'Sell ' + b.name + '?'
    html =
      hint('Remove this attraction and recover ' + money(Math.floor(b.spent * 0.45)) + '.') +
      bar(button('find:' + b.id, 'Cancel'), button('confirmSell', 'Sell', 'bad'))
  } else if (panel === 'staff') {
    let workers = s.people.filter((p) => p.job)
    html =
      row('Monthly wages', money(wages(s))) +
      list(
        Object.entries(jobs).map(([job, [name, cost]]) =>
          button('hire:' + job, 'Hire ' + name + '<small>' + money(cost) + ' / month</small>', 'full'),
        ),
      )
    html +=
      hint('Custodians collect litter. Mechanics service rides. Entertainers lift guest happiness.') +
      head('Team · ' + workers.length) +
      list(
        workers.map((p) =>
          button('person:' + p.id, esc(p.name) + '<small>' + jobs[p.job][0] + '</small>', 'full'),
        ),
      )
  } else if (panel === 'guests') {
    title = 'Guests'
    let crowd = s.people.filter((p) => !p.job)
    let avg = (k) => Math.round(crowd.reduce((n, p) => n + p[k], 0) / Math.max(crowd.length, 1)) + '%'
    html =
      inset(
        row('In the park', crowd.length) +
          row('Happiness', avg('happy')) +
          row('Hunger', avg('hunger')) +
          row('Thirst', avg('thirst')),
      ) +
      bar(button('census', 'Thoughts and activities')) +
      head('Guest list') +
      list(
        crowd.map((p) =>
          button(
            'person:' + p.id,
            '<span>' + esc(p.name) + '</span><small>' + getGuestLabel(p) + '</small>',
            'full',
          ),
        ),
      )
  } else if (panel === 'guest') {
    title = b.name
    html = inset(getGuestLabel(b))
    if (b.job)
      html +=
        row('Monthly wage', money(jobs[b.job][1])) +
        row('Jobs completed', b.tasks || 0) +
        row('Patrol', b.patrol ? 2 * b.patrol.radius + 1 + ' tiles across' : 'Entire park') +
        bar(button('patrol', 'Set patrol area'), button('fire', 'Dismiss', 'bad'))
    else
      html +=
        hint(esc(b.thought || 'Just arrived!')) +
        row('Happiness', Math.round(b.happy) + '%') +
        row('Hunger', Math.round(b.hunger) + '%') +
        row('Thirst', Math.round(b.thirst) + '%') +
        row('Energy', Math.round(b.energy) + '%') +
        row('Nausea', Math.round(b.nausea || 0) + '%') +
        row('Wallet', money(b.wallet)) +
        (b.voucher && net.byId[b.voucher] ? row('Free visit', esc(net.byId[b.voucher].name)) : '') +
        (b.souvenir || b.balloon
          ? row(
              'Carrying',
              [b.balloon ? 'Balloon' : '', b.souvenir ? 'Souvenir' : ''].filter(Boolean).join(', '),
            )
          : '') +
        row('Spent', money(b.spent)) +
        row('Visits', b.visits)
    if (!b.job)
      html += bar(
        button('walk:here', 'Walk from here', 'good'),
        button('watch:' + b.id, 'Follow in 1st person', 'good'),
      )
    html += bar(
      button('follow', follow?.id === b.id ? 'Stop following' : 'Follow on map'),
      button(b.job ? 'tool:staff' : 'guests', 'Back to list'),
    )
  } else if (panel === 'load') {
    title = 'Load saved park?'
    html =
      hint('Your current session will be replaced.') +
      bar(button('menu', 'Back'), button('restore', 'Load', 'good'))
  }
  $('.panel .title span').textContent = title
  let scroll = content.scrollTop
  if (refresh === true) refreshStats(content, html)
  else content.innerHTML = html
  if (first) hoverTile(first)
  content.scrollTop = scroll
  if ($('#history')) {
    let ctx = $('#history').getContext('2d')
    ctx.fillStyle = '#193953'
    ctx.fillRect(0, 0, 300, 108)
    let max = Math.max(...s.history.map((r) => r.attendance), 10)
    ctx.fillStyle = '#fff4c7'
    ctx.font = '18px "Jersey 10"'
    ctx.fillText('Guests per day', 10, 19)
    ctx.fillText('Peak ' + Math.max(...s.history.map((r) => r.attendance)), 215, 19)
    ctx.fillStyle = '#4e7487'
    for (let y of [30, 65, 100]) ctx.fillRect(9, y, 282, 1)
    let w = 282 / s.history.length
    s.history.forEach((r, i) => {
      let h = Math.round((70 * r.attendance) / max)
      ctx.fillStyle = '#7dda86'
      ctx.fillRect(10 + i * w, 100 - h, w - 2, h)
      ctx.fillStyle = '#f7dc65'
      ctx.fillRect(10 + i * w, 99 - h, w - 2, 2)
    })
  }
}

function loadState(data) {
  if (coop.code) throw Error('Leave multiplayer before replacing this park')
  view.cut = false
  let saved = decodePark(data)
  s = saved.s
  cashLabels.clear()
  watchCash(s, displayCash)
  net = saved.net
  lastAuto = s.time
  ad.target = 0
  undoStack = []
  follow = null
  logEntry = s.log[0]
  cameraMotion.cancel()
  view.home()
  view.cameraUpdate()
  view.rebuild(s, net)
  close()
  setSpeed(1)
  message('Welcome to ' + s.name)
}
function transact(n, site, kind) {
  if (s.mode !== 'free' && s.cash + n < 0 && n < 0) throw Error('Not enough cash')
  pay(s, n)
  showCash(s, site, n, kind)
}
function act(command) {
  tooltip()
  let [a, v] = command.split(':'),
    b = selected
  if (a === 'group') return groupAction(v)
  if (a === 'gatewalk') return walkToGate()
  if (a === 'meet' || a === 'trail') return findFriend(v, a === 'trail')
  if (view.walk && panel === 'coop' && ['close', 'exit', 'coop'].includes(a)) return close()
  if (view.walk && !view.riding && a === 'coop') {
    drag = null
    walkHUD.reset()
    show('coop', null, true)
    sync()
    return
  }
  if (a === 'glance') {
    view.glance = !view.glance
    view.lookYaw = view.lookPitch = 0
    view.dirty = true
    sync()
    return
  }
  if (a === 'walk') return toggleWalk(v === 'here' ? b : null)
  if (a === 'watch')
    return watchGuest(v ? s.people.find((g) => g.id === Number(v)) : nearestGuest(s, view.walk))
  if (view.walk && (a === 'unwatch' || (view.riding && a === 'exit' && view.walk.watch)))
    return stopWatching()
  if (view.walk && view.riding && a === 'exit') return leaveLine()
  if (view.walk && !view.riding && !['hostroom', 'leaveroom', 'returnpark'].includes(a)) {
    if (a === 'mouselook') {
      if (document.pointerLockElement === canvas) walkHUD.release()
      else {
        const fallback = () => message('Mouse look unavailable. Drag to look around.')
        try {
          if (!canvas.requestPointerLock) return fallback()
          canvas.requestPointerLock()?.catch(fallback)
        } catch {
          fallback()
        }
      }
      return
    }
    if (a === 'exit' || a === 'close') {
      if (document.pointerLockElement === canvas) return walkHUD.release()
      if (walkHUD.el.classList.contains('photo')) {
        walkHUD.el.classList.remove('photo')
        return
      }
      if (walkHUD.guide) return walkHUD.open(net, view.walk)
      if (view.walk.watch) return stopWatching()
      if (view.walk.attached || view.walk.standby) return leaveLine()
      if (view.walk.trip || view.walk.friend) {
        view.walk.friend = null
        view.walk.trip = null
        return walkHUD.refresh(net, view.walk)
      }
      return toggleWalk()
    }
    if (a === 'walkguide' || a === 'guidetab') {
      if (
        view.walk.watch ||
        view.walk.attached ||
        view.walk.standby ||
        coop.visitPending ||
        coop.outing.joined
      )
        return
      drag = null
      return walkHUD.open(net, view.walk, v)
    }
    if (a === 'walkto') return walkHUD.go(net, view.walk, v.split(',').map(Number))
    if (a === 'walkstop') {
      view.walk.standby = view.walk.friend = null
      view.walk.trip = null
      return walkHUD.refresh(net, view.walk)
    }
    if (a === 'walkpause') return setSpeed(speed ? 0 : lastSpeed)
    if (a === 'leavequeue') return leaveLine()
    if (['board', 'buy', 'interact', 'renew'].includes(a)) return useCounter(a)
    if (a !== 'lighting' && a !== 'save') return
  }
  if (a === 'camera') {
    cameraMotion.cancel()
    view.perspective = v === undefined ? !view.perspective : v === 'true'
    if (!view.perspective) view.pitch = Math.max(0.22, view.pitch)
    view.cameraUpdate()
    clearGuide()
    drawMap()
    updateStats()
    if (panel === 'views') render()
    return
  }
  if (a === 'lighting' || a === 'reflections') {
    if (a === 'lighting') {
      view.lighting = v === undefined ? (view.lighting + 1) % skies.length : Number(v)
      view.renderer.shadowMap.needsUpdate = true
    } else {
      view.reflections = !view.reflections
      rememberView(waterKey, view.reflections)
    }
    view.cameraChanged = view.dirty = true
    updateStats()
    if (panel === 'views') render()
    return
  }
  if (a === 'nexttrain' && view.riding) {
    view.trainIndex = (view.trainIndex + 1) % count(net.byId[view.riding])
    view.dirty = true
    sync()
    return
  }
  if (a === 'hostroom') return coop.start(true, '', $('#playername').value)
  if (a === 'leaveroom' || a === 'returnpark') {
    coop.leave('Playing offline', a === 'returnpark')
    close()
    return
  }
  if (a === 'tool') {
    setTool(v)
    return
  }
  if (a === 'speed') {
    setSpeed([0, 1, 2, 4][+v])
    return
  }
  if (a === 'close' || a === 'exit') {
    if ($('.minimap').classList.contains('big')) {
      $('.minimap').classList.remove('big')
      if (!view.riding) return
    }
    view.riding = null
    follow = null
    drag = null
    close()
    return
  }
  if (
    [
      'overview',
      'coop',
      'menu',
      'finance',
      'events',
      'guests',
      'attractions',
      'help',
      'new',
      'views',
      'scenario',
      'research',
      'promotion',
      'library',
    ].includes(a)
  ) {
    let was = panel
    close()
    if (a !== was) show(a, null, true)
    return
  }
  if (a === 'census' && !v) {
    close()
    show('census', null, true)
    return
  }
  if (managementAction(a, v, b)) return
  if (constructionAction(a, v, b)) return
  if (a === 'undo') return undo()
  if (a === 'rideTab') rideTab = v
  if (a === 'rideMusic') {
    if (!goods[b?.type]?.thrill || !musicChoices.some(([id]) => id === v) || rideMusic(b) === v) return
    rememberUndo({ musicId: b.id, music: b.music })
    b.music = v
    return render()
  }
  if (a === 'status') {
    if (v === 'open' && !b.access) throw Error(b.accessError || 'Connect the queue and exit to paths')
    if (v !== 'closed' && b.broken) throw Error('This ride needs a mechanic')
    resetRide(b, v === 'test')
    b.open = v === 'open'
    if (b.testing) {
      b.distance = 0
      b.maxSpeed = 0
      b.tested = false
      if (!speed) setSpeed(1)
    }
    net = connect(s)
  }
  // Camera actions don't change the toolbar or the open management panel.
  if (a === 'left' || a === 'right') return cameraMotion.turn(a === 'left' ? -1 : 1)
  if (a === 'in' || a === 'out') {
    if (follow) follow.zoom = null
    return cameraMotion.zoomBy(a === 'in' ? 1.2 : 1 / 1.2)
  }
  if (a === 'grid') {
    gridLock = !gridLock
    drawGrid(view, gridLock)
  }
  if (a === 'artstyle') {
    view.finish = v
    view.dirty = true
    rememberView(shadingKey, v)
  }
  if (a === 'detail') {
    view.budget.select(v)
    view.dirty = true
    rememberView(performanceKey, v)
  }
  if (a === 'cashlabels') {
    cashLabels.enabled = !cashLabels.enabled
    cashLabels.clear()
    rememberView(cashKey, cashLabels.enabled)
  }
  if (a === 'home') {
    cameraMotion.cancel()
    view.cut = false
    view.home()
    close()
  }
  if (a === 'map') $('.minimap').classList.toggle('big')
  if (a === 'sound') {
    sound.toggle()
  }
  if (a === 'music') {
    sound.toggleMusic()
    return render()
  }
  if (a === 'rideVolume') {
    sound.adjustRideVolume(+v)
    return render()
  }
  if (a === 'gates') {
    s.open = !s.open
    notice(s, s.open ? 'The park opened.' : 'The park closed. Guests are leaving.')
  }
  if (a === 'fee') s.fee = clamp(s.fee + +v, 0, 25)
  if (a === 'price') b.price = clamp(b.price + +v, 0, 50)
  if (a === 'toggle' && !goods[b.type].thrill) {
    b.open = !b.open
    net = connect(s)
  }
  if (a === 'repair') {
    transact(-75, b, 'service')
    b.broken = false
    b.lastInspection = s.time
    b.condition = 100
    net = connect(s)
    message('Service complete')
  }
  if (a === 'ride') return enterRide(b, Number(v) || 0)
  if (a === 'find') {
    let obj = net.byId[v]
    if (!obj) throw Error('Attraction no longer exists')
    center(obj)
    show('building', obj, true)
    return
  }
  if (a === 'person') {
    let p = s.people.find((p) => p.id === +v)
    if (!p) throw Error('This guest has left')
    if (panel === 'patrol') close()
    center(p)
    show('guest', p, true)
    return
  }
  if (a === 'follow') {
    cameraMotion.cancel()
    follow =
      follow?.id === b.id
        ? null
        : {
            id: b.id,
            x: view.cx,
            z: view.cz,
            zoom: view.zoom,
            start: performance.now(),
          }
  }
  if (a === 'sell') return show('sell', b, true)
  if (a === 'confirmSell') {
    place('remove', b.x, b.z, b.blueprint ? { rideId: b.id } : {})
    close()
    return
  }
  if (a === 'hire') {
    if (s.people.filter((p) => p.job).length >= 50) throw Error('Staff limit reached')
    person(s, v)
    message(jobs[v][0] + ' hired')
  }
  if (a === 'fire') {
    s.people = s.people.filter((p) => p !== b)
    follow = null
    return setTool('staff')
  }
  if (a === 'borrow') {
    if (s.debt >= 20000) throw Error('Loan limit reached')
    s.cash += 1000
    s.debt += 1000
  }
  if (a === 'repay') {
    if (s.debt < 1000) throw Error('No outstanding loan')
    if (s.cash < 1000) throw Error('Not enough cash')
    s.cash -= 1000
    s.debt -= 1000
  }

  if (a === 'save') {
    try {
      localStorage.setItem(storage, personalSave(s, owner()))
      sound.play('notice')
      message('Park saved on this device')
    } catch {
      message('Storage unavailable. Use Export file.', true)
    }
  }
  if (a === 'autosave') {
    autoSave = !autoSave
    lastAuto = s.time
    try {
      localStorage.setItem(slotKey('enabled'), autoSave ? 'yes' : 'no')
    } catch {
      autoSave = false
      throw Error('Storage unavailable')
    }
  }
  if (a === 'slotwrite' || a === 'overwrite') {
    if (a === 'slotwrite') {
      pendingSlot = v
      if (readSetting(slotKey(v))) return show('confirmSlot', null, true)
    }
    saveSlot(pendingSlot)
    return show('library', null, true)
  }
  if (a === 'slotread') {
    pendingSlot = v
    return show('load', null, true)
  }
  if (a === 'load') {
    pendingSlot = ''
    let saved
    try {
      saved = readSetting(storage)
    } catch {
      throw Error('Storage unavailable. Use Import file.')
    }
    if (!saved) throw Error('No saved park on this device')
    return show('load', null, true)
  }
  if (a === 'restore') return loadState(readSetting(pendingSlot ? slotKey(pendingSlot) : storage))
  if (a === 'export') {
    let url = URL.createObjectURL(new Blob([personalSave(s, owner())], { type: 'application/json' }))
    let link = document.createElement('a')
    link.href = url
    link.download = s.name + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (a === 'import') $('#import').click()
  if (a === 'start') {
    loadState(JSON.stringify(newPark(v)))
    if (v !== 'pine' && v !== 'pier' && v !== 'valley' && v !== 'junction') {
      view.cz = 10
      view.cameraUpdate()
      drawMap()
    }
    return
  }
  view.cameraUpdate()
  sync()
  render()
}
function attempt(fn) {
  try {
    coop.edit(fn)
  } catch (e) {
    message(e.message, true)
  }
}
root.addEventListener('click', (e) => {
  let button = e.target.closest('[data-act]')
  if (button) {
    if (button.dataset.act !== 'sound') sound.play('click')
    attempt(() => act(button.dataset.act))
  }
})
root.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'joinroom')
    return attempt(() => coop.start(false, $('#roomcode').value, $('#playername').value))
  if (e.target.id === 'chat') {
    const text = e.target.querySelector('input').value
    e.target.reset()
    coop.chat(text)
    $('#chat input')?.focus()
    return
  }
  let value = e.target.querySelector('input').value.trim()
  if (!value) return
  attempt(() => {
    if (panel === 'building') selected.name = value
    else s.name = value
  })
  render()
  sync()
  message('Name changed')
})
root.addEventListener('change', async (e) => {
  if (e.target.id === 'paint' || e.target.id === 'carpaint') {
    attempt(() => {
      selected[e.target.id === 'paint' ? 'color' : 'carColor'] = e.target.value
      updateWorld()
    })
  }
  if (e.target.id === 'parkname') config.name = e.target.value
  if (e.target.id === 'import') {
    try {
      let file = e.target.files[0]
      if (file) loadState(await file.text())
    } catch {
      message('Could not load this park file', true)
    }
    e.target.value = ''
  }
})
$('.panel .title').onpointerdown = (e) => {
  if (e.target.closest('button')) return
  let r = popup.getBoundingClientRect()
  activePosition = [e.clientX - r.x, e.clientY - r.y]
  $('.panel .title').setPointerCapture(e.pointerId)
}
$('.panel .title').onpointermove = (e) => {
  if (!activePosition) return
  let x = clamp(e.clientX - activePosition[0], 0, innerWidth - popup.offsetWidth),
    y = clamp(e.clientY - activePosition[1], 0, innerHeight - popup.offsetHeight)
  positionPanel = [x, y]
  popup.style.left = x + 'px'
  popup.style.top = y + 'px'
  popup.style.bottom = 'auto'
}
$('.panel .title').onlostpointercapture = () => (activePosition = null)
function place(type, x, z, options = {}) {
  if (goods[type]?.thrill) options = { ...options, ports: { in: null, out: null }, open: false }
  let err = options.rideId ? null : checkBuild(s, net, type, x, z, rotation, options.foot)
  if (err) throw Error(err)
  if (options.spent > s.cash && s.mode !== 'free') throw Error('Not enough cash')
  snapshot()
  let cost = build(s, net, type, x, z, rotation, options)
  costChange()
  updateWorld()
  if (panel === 'paths' && selected && !stepPath) render()
  sound.play(buildSound(type))
  if (goods[type]?.time) {
    let b = s.objects.at(-1)
    notice(s, b.name + ' built.')
    if (b.ports) {
      openGates(b)
      return
    }
    message(b.access ? b.name + ' opened!' : 'Connect ' + b.name + ' to a path')
  } else if (s.mode !== 'free') message((cost > 0 ? '-' : '+') + money(Math.abs(cost)))
}
function brush(x, z, X, Z) {
  let tiles = [[x, z]]
  while (x !== X || z !== Z) {
    if (Math.abs(X - x) > Math.abs(Z - z)) x += Math.sign(X - x)
    else z += Math.sign(Z - z)
    tiles.push([x, z])
  }
  return tiles
}
function canPaint() {
  return (tool === 'paths' && !stepPath) || tool === 'terrain'
}
function preview(x, y) {
  if (panel === 'patrol') {
    const [a, b] = view.tile(x, y)
    if (hover !== key(a, b)) {
      hover = key(a, b)
      drawPatrol(a, b)
    }
    return
  }
  if ((!item && !gateMode) || view.riding || view.walk) return
  let [a, b] = view.tile(x, y, item === 'remove' || stepPath)
  let k = key(a, b) + ':' + rotation + ':' + brushSize
  if (hover === k) return
  hover = k
  optionsAt = [x, y]
  if (gateMode) {
    let message = gateError(s, net, selected, gateMode, a, b, gateIndex)
    showGates([a, b])
    tooltip(message || 'Place ' + (gateMode === 'in' ? 'entrance' : 'exit'), x, y)
    return
  }
  if (item === 'custom') {
    if (s.draft) return
    const draft = blueprintAt(a, b)
    const trace = design(draft)
    const err = validateDesign(s, net, draft, trace)
    drawDraft(view, draft, null, true, !!err, -1, trace)
    highlight(view, layout ? trace.foot : stationTiles(draft), !err)
    tooltip(err || (layout ? 'Layout' : 'Station') + ' · ' + money(trace.cost), x, y)
    return
  }
  if (stepPath && cursor) return
  let tiles =
    canPaint() && drag?.paint
      ? brush(...drag.tile, a, b)
      : item === 'remove'
        ? [[a, b]]
        : cells({ type: item, x: a, z: b, rot: rotation })
  if (tool === 'terrain') tiles = widen(tiles)
  let err = stepPath && s.paths[key(a, b)] ? null : checkBuild(s, net, item, a, b, rotation)
  if (item === 'remove') {
    let obj = net.occupied[key(a, b)]
    if (obj && !(view.cut && s.decks?.[key(a, b)])) tiles = cells(obj)
  }
  if (goods[item]?.time) view.showGhost(item, a, b, rotation, !err)
  highlight(view, tiles, !err && item !== 'remove')
  if (err) tooltip(err, x, y)
  else if (item !== 'remove')
    tooltip(
      stepPath && s.paths[key(a, b)]
        ? 'Start here'
        : goods[item].name + ' · ' + money((canPaint() ? tiles.length : 1) * goods[item].cost),
      x,
      y,
    )
  else tooltip()
}
function tap(e, start) {
  let [x, z] = view.tile(e.clientX, e.clientY, item === 'remove' || stepPath)
  if (panel === 'patrol') {
    if (!inZone(x, z)) throw Error('Include a connected path in the patrol area')
    assignPatrol({ x, z, radius })
    return
  }
  if (gateMode) {
    putGate(x, z)
    return
  }
  if (item === 'custom') {
    if (s.draft && brakeSite >= 0) {
      let best = Infinity,
        idx = -1
      design(s.draft).sites.forEach((site, i) => {
        const pt = V(site.x, s.draft.base + site.h + 0.79, site.z).project(view.cam)
        const d = Math.hypot(
          (pt.x + 1) * view.w * 0.5 - e.clientX,
          (1 - pt.y) * view.h * 0.5 - e.clientY,
        )
        if (d < best) {
          best = d
          idx = i
        }
      })
      if (best < Math.max(16, view.scale * 0.7)) return focusBrake(idx)
      throw Error('Choose a marked straight section')
    }
    if (s.draft) return act(design(s.draft).closed ? 'finish' : 'lay')
    let draft = blueprintAt(x, z)
    changeDraft(s, net, draft)
    layout = null
    sound.play('rail')
    clearGuide()
    sync()
    render()
    return
  }
  if (stepPath) {
    if (!cursor) {
      if (Math.max(Math.abs(x), Math.abs(z)) > LIMIT) throw Error('Outside park limits')
      let deck = s.decks?.[key(x, z)]
      const startTile = !s.paths[key(x, z)]
      if (startTile) place(item, x, z)
      cursor = { x, z, count: startTile ? 1 : 0, h: deck ? deck.low + deck.rise : ground(s, x, z).h }
      if (deck) pathDir = deck.dir
      clearGuide()
      render()
    } else act('extend')
    return
  }
  if (item) {
    if (
      canPaint() &&
      start.paint &&
      (key(...start.tile) !== key(x, z) || (tool === 'terrain' && brushSize > 1))
    ) {
      let tiles = brush(...start.tile, x, z)
      if (tool === 'terrain') tiles = widen(tiles)
      let good = tiles.filter((c) => !checkBuild(s, net, item, ...c, rotation))
      if (!good.length) throw Error('No clear tiles here')
      if (s.mode !== 'free' && good.length * goods[item].cost > s.cash) throw Error('Not enough cash')
      snapshot()
      for (let c of good) build(s, net, item, ...c, rotation)
      costChange()
      updateWorld()
      if (panel === 'paths' && selected) render()
      sound.play(buildSound(item))
      message(
        good.length + ' tiles built' + (tiles.length !== good.length ? ' · Blocked tiles skipped' : ''),
      )
    } else {
      if (item === 'remove') {
        let target = view.select(e.clientX, e.clientY)
        if (view.cut && !target?.type) {
          if (!s.decks?.[key(x, z)]) throw Error('Select underground track or a tunnel path')
          return place('remove', x, z, { pathOnly: true })
        }
        if (target?.blueprint) return place('remove', target.x, target.z, { rideId: target.id })
        if (target?.type) {
          x = target.x
          z = target.z
        }
      }
      place(item, x, z)
    }
    return
  }
  let target = view.select(e.clientX, e.clientY) || (!view.cut && net.occupied[key(x, z)])
  close()
  if (!target) return
  if (target.type === 'gate') show('overview', null, true)
  else if (!target.type) show('guest', target, true)
  else if (goods[target.type].time) show('building', target, true)
  else message(target.name)
}
let pointers = new Map(),
  pinch = 0,
  pointerX = null,
  pointerY = null
canvas.oncontextmenu = (e) => e.preventDefault()
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas && view.walk && !view.riding) {
    look(view.walk, e.movementX * 0.003, -e.movementY * 0.003)
    view.dirty = view.cameraChanged = true
  }
})
canvas.onpointerdown = (e) => {
  if (view.walk && !view.riding) {
    if (document.pointerLockElement === canvas) return walkHUD.release()
    if (drag || walkHUD.guide) return
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    return
  }
  if (view.riding) {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY }
    return
  }
  // Pick against the displayed pose. A click takes control from a wheel
  // gesture immediately, even if its final few pixels are still pending.
  cameraMotion.cancel()
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [e.clientX, e.clientY])
  if (pointers.size === 2) {
    let [a, b] = [...pointers.values()]
    pinch = Math.hypot(a[0] - b[0], a[1] - b[1])
    drag = null
    return
  }
  drag = {
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    tile: view.tile(e.clientX, e.clientY),
    paint: item && canPaint() && e.button === 0 && !e.shiftKey && !e.altKey,
    orbit: e.button === 1 || e.altKey,
    button: e.button,
    moved: false,
  }
}
canvas.onpointermove = (e) => {
  let x = e.clientX,
    y = e.clientY
  if (view.walk && !view.riding) {
    if (drag?.id === e.pointerId) {
      look(view.walk, (x - drag.x) * 0.006, (drag.y - y) * 0.006)
      drag.x = x
      drag.y = y
      view.dirty = view.cameraChanged = true
    }
    return
  }
  if (view.riding) {
    if (drag) {
      view.lookYaw -= (x - drag.x) * 0.006
      view.lookPitch = clamp(view.lookPitch + (y - drag.y) * 0.006, -1.2, 1.2)
      drag = { x, y }
      view.dirty = true
    }
    return
  }
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [x, y])
  if (pointers.size >= 2) {
    let [a, b] = [...pointers.values()],
      d = Math.hypot(a[0] - b[0], a[1] - b[1])
    const zoom = d && pinch ? clamp((view.zoom * d) / pinch, 0.5, 3.8) : view.zoom
    pinch = d
    if (zoom === view.zoom) return
    if (follow) follow.zoom = null
    view.zoom = zoom
    view.cameraUpdate()
    drawMap()
    return
  }
  if (!drag) {
    pointerX = x
    pointerY = y
    preview(x, y)
    return
  }
  if (!drag.moved) {
    if (Math.hypot(x - drag.x, y - drag.y) <= 4) return
    drag.moved = true
    if (!drag.paint) {
      clearGuide()
      follow = null
    }
  }
  if (drag.paint && terrace) {
    gradeLand(drag, y, false)
    return
  }
  if (drag.paint) {
    preview(x, y)
    return
  }
  // A mouse can report many positions per frame. Retain the last position
  // and apply the full displacement from the last drawn pose, without easing.
  drag.nextX = x
  drag.nextY = y
}
function applyDrag() {
  if (drag?.nextX == null) return
  const dx = drag.nextX - drag.lastX,
    dy = drag.nextY - drag.lastY
  drag.lastX = drag.nextX
  drag.lastY = drag.nextY
  drag.nextX = drag.nextY = null
  if (!dx && !dy) return
  if (drag.orbit) {
    view.yaw -= dx * 0.008
    view.pitch = clamp(view.pitch + dy * 0.006, view.perspective ? 0.07 : 0.22, 1.38)
    view.cameraUpdate()
  } else view.pan(-dx, -dy)
  drawMap()
}
canvas.onpointerup = (e) => {
  applyDrag()
  pointers.delete(e.pointerId)
  let start = drag
  drag = null
  if (!start || view.riding || view.walk) return
  if (!start.moved && start.button === 2) {
    close()
    return
  }
  if (start.paint && terrace && start.moved) {
    attempt(() => gradeLand(start, e.clientY, true))
    return
  }
  if (start.paint || (!start.moved && start.button === 0)) attempt(() => tap(e, start))
}
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  drag = null
}
canvas.onpointerleave = () => {
  pointerX = pointerY = null
  if (!drag) clearGuide()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (view.riding || view.walk) return
  if (follow) follow.zoom = null
  pointerX = e.clientX
  pointerY = e.clientY
  cameraMotion.wheel(e)
}
window.onresize = () => {
  cameraMotion.cancel()
  view.resize()
  drawMap()
  positionPanel = null
  popup.style.left = ''
  popup.style.top = ''
  popup.style.bottom = ''
}
window.onblur = () => {
  cameraMotion.cancel()
  pointerX = pointerY = null
  walkHUD.keys.clear()
  walkHUD.resetStick()
  panKeys.clear()
  pointers.clear()
  drag = null
}
window.onkeydown = (e) => {
  let k = e.key.toLowerCase()
  if (k === 'escape') {
    if (e.repeat) return
    attempt(() => act('exit'))
    return
  }
  if (e.target.matches('input,textarea,select')) return
  if (view.walk && panel === 'coop' && k !== 'p') return
  if (k === ' ') {
    e.preventDefault()
    if (!e.repeat) attempt(() => setSpeed(speed ? 0 : lastSpeed))
    return
  }
  if (k === 'l' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) return act('lighting')
  if (view.walk && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && k === 'f') {
    if (view.walk.watch) return stopWatching()
    if (!view.riding && !view.walk.standby && !walkHUD.guide) return act('watch')
  }
  if (view.riding) return
  if (!e.ctrlKey && !e.metaKey && !e.altKey && k === 'x' && !e.repeat) return attempt(() => act('walk'))
  if (view.walk) {
    if ((e.ctrlKey || e.metaKey) && k === 's') {
      e.preventDefault()
      return act('save')
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (k === 'p' && !e.repeat) return act('coop')
    if (k === 'm' && !e.repeat) return act('walkguide')
    if (walkHUD.guide) return
    if (k === 'c' && !e.repeat) return act('mouselook')
    if (k === 'h' && !e.repeat) {
      walkHUD.el.classList.toggle('photo')
      return
    }
    if (k === 'e' && !e.repeat) return attempt(() => act('interact'))
    if (
      [
        'w',
        'a',
        's',
        'd',
        'arrowup',
        'arrowdown',
        'arrowleft',
        'arrowright',
        'shift',
        'pageup',
        'pagedown',
      ].includes(k)
    ) {
      e.preventDefault()
      walkHUD.keys.add(k)
    }
    return
  }
  if ((k === 'enter' || k === 'backspace') && (item === 'custom' || stepPath)) {
    e.preventDefault()
    if (e.repeat) return
    if (k === 'backspace') return attempt(undo)
    if (brakeSite >= 0) return attempt(() => act('changebrake'))
    if (item === 'custom' && s.draft)
      attempt(() => act(proposal ? 'accept' : design(s.draft).closed ? 'finish' : 'lay'))
    if (stepPath && cursor) attempt(() => act('extend'))
    return
  }
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') {
      e.preventDefault()
      attempt(undo)
    }
    if (k === 's') {
      e.preventDefault()
      act('save')
    }
    return
  }
  if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) {
    e.preventDefault()
    panKeys.add(k)
  }
  if (e.repeat) return
  if (k >= '1' && k <= '8' && k.length === 1) setTool(Object.keys(tools)[+k - 1])
  let action = {
    v: 'camera',
    q: 'left',
    e: 'right',
    home: 'home',
    '+': 'in',
    '=': 'in',
    '-': 'out',
    r: 'rotate',
    m: 'map',
    u: 'cut',
    p: 'coop',
    j: 'research',
    f: 'finance',
    g: 'guests',
  }[k]
  if (action) attempt(() => act(action))
}
window.onkeyup = (e) => {
  panKeys.delete(e.key.toLowerCase())
  walkHUD.keys.delete(e.key.toLowerCase())
}
// Background windows may suspend rendering. Advance the host clock on a timer too.
setInterval(() => {
  if (!coop.host || !document.hidden) return
  const now = performance.now()
  coop.outing.advance(now)
  if (!speed) return
  let delta = Math.min((now - last) * 0.001, 2) * speed
  last = now
  while (delta > 0) {
    step(s, net, Math.min(delta, 0.1))
    delta -= 0.1
  }
}, 500)
let last = performance.now(),
  lastTesting = false,
  logEntry = null
function frame(now) {
  let dt = clamp((now - last) * 0.001, 0, 0.25)
  last = now
  net.remote = coop.guest
  let elapsed = dt * speed
  for (let d = elapsed; d > 0; d -= 0.1) step(s, net, Math.min(0.1, d))
  updateCompany(now, dt)
  if (view.walk) visitFrame(dt)
  applyDrag()
  const adjusted = cameraMotion.advance(dt, walkHUD.reduced)
  if (adjusted) drawMap()
  if (view.walk && !view.riding && panel !== 'coop') {
    if (walkHUD.tick(view.walk, net, dt, view.dirty)) view.dirty = view.cameraChanged = true
  } else if (panKeys.size) {
    let has = (a, b) => (panKeys.has(a) || panKeys.has(b) ? 1 : 0)
    view.pan(
      (has('d', 'arrowright') - has('a', 'arrowleft')) * dt * 490,
      (has('s', 'arrowdown') - has('w', 'arrowup')) * dt * 490,
    )
    follow = null
    if (hover !== null) clearGuide()
    drawMap()
  }
  if (follow) {
    let p = s.people.find((p) => p.id === follow.id)
    if (p) {
      const [x, z] = guestPosition(p)
      const { cx, cz, zoom } = view
      const mix = walkHUD.reduced ? 1 : T.MathUtils.smoothstep(now - follow.start, 0, 650)
      view.cx = T.MathUtils.lerp(follow.x, x, mix)
      view.cz = T.MathUtils.lerp(follow.z, z, mix)
      if (follow.zoom != null) {
        view.zoom = T.MathUtils.lerp(follow.zoom, Math.max(1.65, follow.zoom), mix)
        if (mix === 1) follow.zoom = null
      }
      if (view.cx !== cx || view.cz !== cz || view.zoom !== zoom) view.cameraUpdate()
    } else follow = null
  }
  // preview() already retains a guide while the pointer covers the same tile.
  if (adjusted && !drag && pointerX !== null) preview(pointerX, pointerY)
  if (now - tick > 420) {
    tick = now
    if (!coop.guest && autoSave && s.time - lastAuto >= DAY * 3) {
      saveSlot('auto')
      lastAuto = s.time
    }
    updateStats()
    if (panel === 'guest' && !s.people.includes(selected)) {
      close()
      message('Guest left the park')
    }
    if (
      ['building', 'overview', 'guest', 'finance', 'events', 'research', 'promotion', 'census'].includes(
        panel,
      ) &&
      !popup.contains(document.activeElement) &&
      (rideTab === 'blocks' || !popup.matches(':hover'))
    )
      render(true)
    if (s.log[0] !== logEntry) {
      logEntry = s.log[0]
      if (!view.walk && logEntry && !logEntry.message.endsWith(' built.')) {
        sound.play('notice')
        message(logEntry.message)
      }
    }
    if (view.walk && !view.riding && !walkHUD.guide) walkHUD.refresh(net, view.walk)
    if (follow) drawMap()
  }
  if (panel === 'building' && !!selected?.testing !== lastTesting) {
    lastTesting = !!selected.testing
    render(true)
  }
  if (opening) view.prepareWalk(startWalk(s, net, view), now)
  view.frame(elapsed, now, walkHUD.reduced)
  if (opening) {
    opening.remove()
    opening = null
  }
  paintMap(now)
  cashLabels.draw(view, now, walkHUD.reduced)
  sound.update(view, speed)
  requestAnimationFrame(frame)
}
sync()
if (document.body.dataset.walk) {
  const [cx, cz, yaw] = document.body.dataset.walk.split(',').map(Number)
  toggleWalk(null, { cx, cz, walkYaw: yaw })
}
requestAnimationFrame(frame)
function widen(tiles) {
  let all = new Map()
  for (let [x, z] of tiles)
    for (let i = 0; i < brushSize; i++)
      for (let j = 0; j < brushSize; j++) {
        let a = x + i - Math.floor(brushSize / 2),
          b = z + j - Math.floor(brushSize / 2)
        all.set(key(a, b), [a, b])
      }
  return [...all.values()]
}
function showSection() {
  let p = pathSection(s, net, item, cursor, pathDir, pathRise, dig),
    k = new Kit()
  trestle(
    k,
    p.x,
    p.z,
    p,
    p.error ? 0xee4732 : 0xf5d650,
    Math.min(height(s, p.x, p.z), Math.min(p.low, p.h) * 0.38 - 0.1),
  )
  pointer(k, p.x, p.h * 0.38 + 0.48, p.z, p.dir)
  highlight(view, [[p.x, p.z]], !p.error, k)
  return p
}
function showGates(tile) {
  let b = selected,
    k = new Kit(),
    slots = gateChoices(b, gateIndex).filter(
      ([x, z]) => !gateError(s, net, b, gateMode, x, z, gateIndex),
    )
  let c = tile && slots.find(([x, z]) => x === tile[0] && z === tile[1])
  if (c) {
    const top = pathY(s, ...c),
      h = stationHeight(b, gateIndex),
      direct = h < 0 && top - (b.blueprint.base + h) <= 1
    booth(k, c[0], top, c[1], c[2], gateMode === 'in', direct)
    if (h < 0 && !direct) lift(k, c[0], c[1], c[2], top, b.blueprint.base + h, gateMode === 'in')
  }
  highlight(view, slots, true, k)
}
function openGates(b) {
  const missing = stations(b).findIndex((st) => st.repairGate)
  const index = missing >= 0 ? missing : panel === 'paths' ? gateIndex : 0
  close()
  tool = 'rides'
  gateIndex = index
  view.cut = stationHeight(b, gateIndex) < 0
  const st = stations(b)[gateIndex]
  gateMode = st.repairGate || 'in'
  if (b.stops?.length) center(st)
  canvas.className = 'build'
  drawGrid(view, true)
  sync()
  show('gates', b)
}
function finishGates(b) {
  close()
  show('building', b, true)
  if (!b.access) message(b.accessError || 'Connect the queue and exit to paths')
}
function putGate(x, z) {
  let b = selected,
    message = gateError(s, net, b, gateMode, x, z, gateIndex)
  if (message) throw Error(message)
  snapshot()
  setGate(s, net, b, gateMode, x, z, gateIndex)
  costChange()
  let st = stations(b)[gateIndex]
  if (st.ports.in && st.ports.out && missingStation(b) >= 0) {
    gateIndex = missingStation(b)
    view.cut = stationHeight(b, gateIndex) < 0
    st = stations(b)[gateIndex]
    center(st)
  }
  gateMode = st.ports.in ? 'out' : 'in'
  updateWorld()
  sound.play('hammer')
  if (missingStation(b) >= 0) render()
  else if (!b.access) setTool('paths', b)
  else finishGates(b)
}
function centerEnd() {
  if (!s.draft) return
  let p = design(s.draft).end
  center(p)
}
function constructionAction(a, v, b) {
  if (a === 'cut' || a === 'dig') {
    if (a === 'dig') {
      dig = !dig
      if (dig) view.cut = true
    } else view.cut = !view.cut
    view.dirty = true
    clearGuide()
    sync()
    if (panel) render()
    return true
  }
  if (a === 'visitstop' || a === 'gstation') {
    const stop = stations(b)[+v]
    view.cut = stationHeight(b, +v) < 0
    sync()
    if (a === 'gstation') {
      gateIndex = +v
      gateMode = stop.repairGate || 'in'
      render()
    }
    center(stop)
    return true
  }
  if (a === 'editbrakes' || a === 'brakesite') {
    focusBrake(a === 'editbrakes' ? 0 : brakeSite + Number(v))
    return true
  }
  if (a === 'changebrake') {
    changeDraft(s, net, replaceBrake(s.draft, design(s.draft).sites[brakeSite]))
    sound.play('rail')
    sync()
    render()
    return true
  }
  if (a === 'endbrakes') {
    brakeSite = -1
    render()
    return true
  }
  if (a === 'blockshelp') {
    message(
      'Stations and block brakes divide the route. Keep one section empty and a full train length between signals.',
    )
    return true
  }
  if (a === 'signal') {
    const train = view.trains.find((t) => t.b === b)
    const line = markers(b)[+v],
      p = train.curve.getPointAt((line.u + headOffset(b) / train.length) % 1)
    view.cut = p.y < 0
    center({ x: b.x + p.x, z: b.z + p.z })
    sync()
    return true
  }
  if (a === 'land') {
    findLand()
    return true
  }
  if (a === 'terrace') {
    terrace = !terrace
    item = 'raise'
    clearGuide()
    render()
    return true
  }
  if (a === 'edittrack') {
    editTrack(s, b)
    undoStack = []
    updateWorld()
    setTool('rides')
    message('Edit block brakes or use Back to rebuild track')
    return true
  }
  if (a === 'savelayout') {
    saveTrack(b)
    return true
  }
  if (a === 'locked') {
    close()
    show('research', null, true)
    message('Choose ' + projectName(v) + ' and fund research')
    return true
  }
  if (a === 'junction' || a === 'cavern' || a === 'layout' || a === 'template') {
    layout =
      a === 'junction'
        ? junctionLine(family)
        : a === 'cavern'
          ? cavernLine()
          : a === 'template'
            ? template(family)
            : loadTracks()[+v]
    if (!layout) throw Error('Layout missing')
    family = layout.family || 'custom'
    if (!available(s, family)) {
      layout = null
      throw Error('Research this design first')
    }
    item = 'custom'
    if (layout.depth || layout.pieces.some((p) => p.dig)) {
      view.cut = true
      view.dirty = true
      sync()
    }
    rotation = layout.dir
    canvas.className = 'build'
    clearGuide()
    drawGrid(view, true)
    render()
    return true
  }
  if (a === 'water') {
    setTool('terrain')
    item = 'water'
    render()
    return true
  }
  if (a === 'resume') {
    setTool('rides')
    centerEnd()
    return true
  }
  if (a === 'tab') {
    tab = v
    render()
    return true
  }
  if (a === 'catalog') {
    if (item === 'custom' && s.draft) return true
    setTool(tool)
    return true
  }
  if (a === 'pick') {
    if (families[v]) {
      family = s.draft?.family || v
      v = 'custom'
    }
    if (tool === 'rides' && v !== 'custom' && view.cut) {
      view.cut = false
      sync()
    }
    item = v
    stationDepth = 0
    rotation = 0
    piece = defaultPiece()
    canvas.className = 'build'
    terrace = false
    layout = null
    clearGuide()
    drawGrid(view, true)
    if (item === 'custom' && s.draft) {
      if (design(s.draft).end.h < 0) {
        view.cut = true
        dig = true
        sync()
      }
      centerEnd()
    }
    content.scrollTop = 0
    render()
    return true
  }
  if (a === 'gate') {
    gateMode = v
    render()
    return true
  }
  if (a === 'operations') {
    finishGates(b)
    return true
  }
  if (a === 'ridepaths') {
    setTool('paths', b)
    return true
  }
  if (a === 'regularpath') return constructionAction('pick', 'path', b)
  if (a === 'pathsAt') {
    focusPaths(b, +v)
    render()
    return true
  }
  if (a === 'gateset') {
    openGates(b)
    return true
  }
  if (a === 'autogates') {
    snapshot()
    autoGates(s, net, b)
    costChange()
    updateWorld()
    if (missingStation(b) < 0) finishGates(b)
    else {
      render()
      message('Clear more land along the ride edge', true)
    }
    return true
  }
  if (a === 'brush') brushSize = clamp(brushSize + Number(v), 1, 7)
  else if (a === 'depth') {
    const depths = [0, 3, 4, 5, 6, 7, 8]
    stationDepth = depths[clamp(depths.indexOf(stationDepth) + Number(v), 0, depths.length - 1)]
    view.cut = !!stationDepth
    dig = !!stationDepth
    view.dirty = true
    clearGuide()
  } else if (a === 'size') stationSize = clamp(stationSize + Number(v), 3, 6)
  else if (a === 'rotate' && item) {
    rotation = (rotation + 1) % 4
    clearGuide()
  } else if (a === 'pathmode') {
    stepPath = v === 'true'
    cursor = null
    pathRise = 0
    clearGuide()
  } else if (a === 'pathdir') pathDir = +v
  else if (a === 'pathrise') pathRise = +v
  else if (a === 'extend') {
    let section = pathSection(s, net, item, cursor, pathDir, pathRise, dig)
    if (section.error) throw Error(section.error)
    snapshot()
    extendPath(s, net, item, section)
    costChange()
    cursor = { x: section.x, z: section.z, h: section.h, count: cursor.count + 1 }
    updateWorld()
    sound.play(buildSound(item))
  } else if (a === 'piece') {
    if (!['left', 'right', 'rail'].includes(v) || !['left', 'right', 'rail'].includes(piece.kind))
      piece = defaultPiece()
    piece.kind = v
    if (v === 'station') piece.size = s.draft.size
    if (isBend(piece)) piece.slope = clamp(piece.slope, -1, 1)
  } else if (a === 'radius') piece.radius = +v
  else if (a === 'bank') piece.roll = +v
  else if (a === 'slope') {
    piece.slope = +v
    if (piece.slope <= 0) piece.chain = false
  } else if (a === 'chain') {
    piece.chain = !piece.chain
    if (piece.chain && piece.slope <= 0) piece.slope = 1
  } else if (a === 'locate') centerEnd()
  else if (a === 'route')
    proposal = { ...s.draft, pieces: [...s.draft.pieces, ...routeHome(s, net, s.draft)] }
  else if (a === 'lay' || a === 'accept') {
    if (a === 'lay' && proposal) throw Error('Confirm or cancel the proposed return')
    let next = a === 'accept' ? proposal : advance(s, net, s.draft, nextPiece()).next
    changeDraft(s, net, next)
    proposal = null
    sound.play('rail')
    if (!['rail', 'left', 'right'].includes(piece.kind)) piece = defaultPiece()
    let end = design(next).end,
      screen = V(end.x, end.h + next.base + 0.65, end.z).project(view.cam)
    if (
      Math.abs(screen.x) > 0.82 ||
      Math.abs(screen.y) > 0.77 ||
      screen.x < -1 + (2 * (popup.offsetWidth + 42)) / innerWidth
    )
      centerEnd()
  } else if (a === 'finish') {
    if (!s.draft) throw Error('Place a station first')
    let obj = complete(s, net)
    undoStack = []
    updateWorld()
    center(obj)
    view.cut = false
    if (missingStation(obj) < 0) finishGates(obj)
    else openGates(obj)
    return true
  } else if (a === 'canceltrack') {
    show('canceltrack')
    return true
  } else if (a === 'discard') {
    changeDraft(s, net, null)
    close()
    return true
  } else return false
  sync()
  render()
  if ((a === 'size' || a === 'depth' || a === 'rotate' || a === 'brush') && optionsAt) {
    hover = null
    preview(...optionsAt)
  }
  return true
}

function blueprintAt(x, z) {
  return {
    x,
    z,
    dir: rotation,
    family,
    base: height(s, x, z),
    size: layout?.size || stationSize,
    depth: layout ? layout.depth || 0 : stationDepth,
    trains: layout?.trains,
    pieces: layout?.pieces || [],
  }
}
function findLand() {
  const position =
    item === 'custom' ? nearestPlot(s, net, view.cx, view.cz, rotation, blueprintAt) : findBuildingPlot()
  if (!position) throw Error('No clear plot found')
  center(position)
  message('Suitable ground at the center of the view')
}
function findBuildingPlot() {
  let best = Infinity,
    position
  for (let x = -26; x <= 26; x++)
    for (let z = -26; z <= 26; z++) {
      let score = Math.hypot(x - view.cx, z - view.cz)
      if (score >= best || checkBuild(s, net, item, x, z, rotation)) continue
      for (let c of cells({ type: item, x, z, rot: rotation }))
        if (net.occupied[key(...c)]) score += 0.33
      if (score < best) {
        best = score
        position = { x, z }
      }
    }
  return position
}
const layoutsKey = gameId + '-blueprints'
function loadTracks() {
  try {
    const all = JSON.parse(readSetting(layoutsKey) || '[]')
    return all.slice(0, 15).filter((t) => {
      try {
        return typeof t.name === 'string' && design(t).closed
      } catch {
        return false
      }
    })
  } catch {
    return []
  }
}
function saveTrack(b) {
  const { size, dir, pieces, depth } = b.blueprint
  let entry = {
    name: b.name,
    x: 0,
    z: 0,
    base: 0,
    family: familyOf(b),
    dir,
    size,
    pieces,
    depth,
    trains: count(b),
  }
  let saved = loadTracks().filter((t) => t.name !== entry.name)
  localStorage.setItem(layoutsKey, JSON.stringify([entry, ...saved].slice(0, 15)))
  message('Layout saved under Rides › Saved')
}
function gradeLand(start, y, commit) {
  let shift = clamp(Math.round((start.y - y) / 19), -7, 7)
  tooltip()
  if (!shift) {
    view.clear(view.guide)
    view.guide = null
    return
  }
  let plots = widen([start.tile]),
    changes = [],
    type = shift > 0 ? 'raise' : 'lower',
    cost = 0
  let k = new Kit()
  for (let [a, b] of plots) {
    if (checkBuild(s, net, type, a, b, 0)) continue
    let l = ground(s, a, b),
      h = clamp(l.h + shift, -2, 5)
    changes.push([key(a, b), { ...l, h }])
    cost += Math.abs(h - l.h) * goods[type].cost
    k.box(shift > 0 ? 0xaecb56 : 0xe59735, a, h * 0.38 + 0.029, b, 0.982, 0.058, 0.982)
    for (let t of [-0.46, 0.46])
      k.beam(0xffdf43, V(a + t, l.h * 0.38, b + t), V(a + t, h * 0.38, b + t), 0.033)
  }
  if (!commit) {
    highlight(view, plots, changes.length > 0, k)
    tooltip((shift > 0 ? 'Raise ' : 'Lower ') + Math.abs(shift) + ' · ' + money(cost), start.x, y)
    return
  }
  clearGuide()
  if (!changes.length) throw Error('Clear the land first')
  if (s.mode !== 'free' && s.cash < cost) throw Error('Not enough cash')
  snapshot()
  for (let [id, l] of changes) s.land[id] = l
  pay(s, -cost)
  costChange()
  updateWorld()
  sound.play('earth')
}

function inZone(x, z) {
  return (
    Math.abs(x) <= LIMIT &&
    Math.abs(z) <= LIMIT &&
    net.walk.some(([a, b]) => Math.abs(a - x) <= radius && Math.abs(b - z) <= radius)
  )
}
function drawPatrol(x, z) {
  const tiles = []
  for (let i = -radius; i <= radius; i++)
    for (let j = -radius; j <= radius; j++) {
      if (Math.abs(x + i) > LIMIT || Math.abs(z + j) > LIMIT) continue
      if (Math.abs(i) === radius || Math.abs(j) === radius || net.links[key(x + i, z + j)])
        tiles.push([x + i, z + j])
    }
  highlight(view, tiles, inZone(x, z))
}
function assignPatrol(zone) {
  const p = selected
  p.patrol = zone
  p.service = 0
  p.route = []
  p.u = 0
  close()
  show('guest', p, true)
  message(zone ? 'Patrol assigned' : 'Patrolling the whole park')
}
function managementAction(a, v, b) {
  if (a === 'patrol') {
    follow = null
    radius = b.patrol?.radius || 6
    canvas.className = 'build'
    drawGrid(view, true)
    show('patrol', b)
    drawPatrol(b.patrol?.x ?? b.x, b.patrol?.z ?? b.z)
    return true
  }
  if (a === 'unassign') {
    assignPatrol(null)
    return true
  }
  if (a === 'radiuspatrol') {
    radius = +v
    drawPatrol(b.patrol?.x ?? b.x, b.patrol?.z ?? b.z)
  } else if (a === 'sort') sort = v
  else if (a === 'census') census = v
  else if (a === 'budget') s.lab.budget = +v
  else if (a === 'project') s.lab.target = v
  else if (a === 'adkind') {
    ad.kind = v
    ad.target = 0
  } else if (a === 'adtarget') ad.target = +v
  else if (a === 'addays') ad.days = +v
  else if (a === 'launchad') {
    advertise(s, ad.kind, ad.days, ad.target)
    message('Campaign launched')
  } else if (a === 'basepark') config.map = v
  else if (a === 'progression') config.research = v === 'true'
  else if (a === 'objective') {
    config.goal = v
    config.target = objectives[v][1]
  } else if (a === 'goalvalue') {
    const [, , step, min, max] = objectives[config.goal]
    config.target = +clamp(config.target + step * Number(v), min, max).toFixed(1)
  } else if (a === 'days') config.days = clamp(config.days + 30 * Number(v), 30, 720)
  else if (a === 'grant') config.cash = clamp(config.cash + 2000 * Number(v), 2000, 100000)
  else if (a === 'createpark') {
    config.name = $('#parkname').value
    loadState(JSON.stringify(createScenario(config)))
    if (config.map !== 'pier') {
      view.cz = 10
      view.cameraUpdate()
      drawMap()
    }
    return true
  } else if (a === 'inspect') b.inspect = +v
  else if (a === 'maxwait') b.maxWait = clamp((b.maxWait ?? 3) + Number(v), 2, 30)
  else if (a === 'minload') b.minLoad = +v
  else if (['cars', 'trains', 'laps', 'pace'].includes(a)) {
    if (b.open || b.testing) throw Error('Close the ride to change its configuration')
    if (a === 'trains') {
      const next = count(b) + Number(v)
      if (next < 1) return true
      if (next > trainLimit(b))
        throw Error(
          markers(b).length <= next
            ? 'Add another block brake and keep one section free'
            : 'Shorten the cars or leave more space between signals',
        )
      setTrainCount(b, next)
    }
    if (a === 'cars') {
      const cars = clamp(carCount(b) + Number(v), 2, familyOf(b) === 'railway' ? 6 : 8)
      if (count(b) > trainLimit({ ...b, cars }))
        throw Error('A block is too short. Reduce the number of trains first.')
      b.cars = cars
    }
    if (a === 'laps' && !b.stops?.length) b.laps = clamp((b.laps || 1) + Number(v), 1, 4)
    if (a === 'pace') b.pace = +v
    b.tested = false
    resetRide(b)
    if (a === 'trains' || a === 'cars') updateWorld()
  } else return false
  render()
  sync()
  return true
}

let touched = false
for (const type of ['pointerdown', 'keydown'])
  addEventListener(type, () => (touched = true), { once: true, capture: true })
keepFresh({
  untouched: () => !touched && !coop.guest,
  notify: () => message('A new version is ready. Save your park, then refresh the page.'),
})
