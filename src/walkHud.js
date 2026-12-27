import { active, findRoute, money, key } from './park.js'
import { counters, passFor, unavailable, pocket, atEntrance } from './visit.js'
import { platform } from './operations.js'
import { entrances, interaction, tileOf, nearestPath, walkStep, walkTo } from './walk.js'
import { icon } from './icons.js'

import { extent, mapBackground } from './guideMap.js'

function drawGuide(canvas, paper, p, sites, compact, friends = []) {
  const ctx = canvas.getContext('2d'),
    size = canvas.width
  ctx.resetTransform()
  ctx.fillStyle = '#385442'
  ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingEnabled = false
  const scale = compact ? size / 20 : size / (extent * 2)
  ctx.translate(size / 2, size / 2)
  ctx.scale(scale, scale)
  if (compact) ctx.translate(-p.x, -p.z)
  ctx.drawImage(paper, -extent, -extent, extent * 2, extent * 2)
  if (p.trip) {
    ctx.beginPath()
    ctx.moveTo(p.x, p.z)
    for (const q of p.trip.steps) ctx.lineTo(...q)
    ctx.strokeStyle = '#572039'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1.15
    ctx.stroke()
    ctx.strokeStyle = '#ffef25'
    ctx.lineWidth = 0.58
    ctx.stroke()
  }
  for (const site of sites) {
    const [x, z] = site.at
    ctx.fillStyle = '#342123'
    ctx.fillRect(x - 0.75, z - 0.75, 1.5, 1.5)
    ctx.fillStyle = active(site.ride) ? (site.food ? '#ff8041' : '#ffde40') : '#9dada7'
    ctx.fillRect(x - 0.57, z - 0.57, 1.14, 1.14)
  }
  for (const f of friends) {
    if (!f.pose) continue
    ctx.beginPath()
    ctx.arc(f.pose.x, f.pose.z, compact ? 0.53 : 0.83, 0, Math.PI * 2)
    ctx.strokeStyle = '#152737'
    ctx.lineWidth = 0.42
    ctx.stroke()
    ctx.fillStyle = f.color
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.fillRect(f.pose.x - 0.14, f.pose.z - 0.14, 0.28, 0.28)
  }
  // Match the little red flag on the park menu. Anchor the foot at the
  // selected tile so the gate remains visible under the pennant.
  const goal = p.trip?.steps.at(-1)
  if (goal) {
    ctx.save()
    ctx.translate(goal[0], goal[1])
    ctx.scale(0.25, 0.25)
    ctx.fillStyle = '#372030'
    ctx.fillRect(-2, -18, 3, 19)
    ctx.fillRect(-1, -17, 14, 9)
    ctx.fillStyle = '#fff9cf'
    ctx.fillRect(-1, -17, 1, 16)
    ctx.fillRect(1, -16, 11, 7)
    ctx.fillStyle = '#e5211e'
    ctx.fillRect(1, -15, 10, 6)
    ctx.fillStyle = '#ff835a'
    ctx.fillRect(1, -15, 9, 1)
    ctx.restore()
  }
  ctx.translate(p.x, p.z)
  ctx.rotate(p.yaw)
  if (compact) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 6, -2.27, -0.87)
    ctx.closePath()
    ctx.fillStyle = '#fff7b176'
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(0, -1.42)
  ctx.lineTo(0.94, 0.92)
  ctx.lineTo(0, 0.54)
  ctx.lineTo(-0.94, 0.92)
  ctx.closePath()
  ctx.fillStyle = '#1b6cf5'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.62
  ctx.strokeStyle = '#132441'
  ctx.stroke()
  ctx.strokeStyle = '#ffffed'
  ctx.lineWidth = 0.32
  ctx.stroke()
  ctx.fill()
}

export class WalkHUD {
  constructor(root, { button, esc, canvas }) {
    this.esc = esc
    this.button = button
    const el = (this.el = document.createElement('section'))
    el.className = 'walk-hud'
    el.hidden = true
    el.innerHTML = `
      <button data-act="walkguide" class="walk-map bank" aria-label="Park guide (M)" data-tip="Pick a path or ride to walk to (M)">
        <canvas width="200" height="200" aria-label="Your position on the paths"></canvas><span class="north">N</span>
        <span class="title">${icon('map', 18)} Park guide</span>
      </button>
      <div class="walk-kit bank">
      <div class="walk-tools">
        ${button('mouselook', icon('eye', 23), '', 'Mouse look (C) · Click to release')}
        ${button('lighting', icon('twilight', 23), '', 'Change lighting (L)')}
        ${button('walkpause', icon('pause', 20), '', 'Pause or resume the park (Space)')}
        ${button('walk', 'Exit walk', 'bad', 'Return to park management (Esc)')}
      </div>
      <div class="walk-pocket">
        <span class="cash">${icon('money', 21)}<b></b></span>
        ${['burger', 'drink'].map((k, i) => button('guidetab:food', icon(k, 22) + '<span><i></i></span>', 'need', i ? 'Thirst · Find a drink' : 'Hunger · Find food')).join('')}
        ${button('guidetab:guests', icon('walk', 20), '', 'Follow a guest (F for nearest)')}
      </div>
      <div class="walk-friends">${button('coop', icon('people', 20) + '<span>Friends</span>', '', 'Friends and multiplayer (P)')}</div>
      </div>
      <div class="treat" hidden aria-live="polite"></div>
      <div class="walk-stick" role="group" aria-label="Drag to walk"><span></span></div>
      <div class="walk-foot">
        <div class="walk-action bank" aria-live="polite" hidden></div>
        <div class="walk-help"><kbd>WASD</kbd> Walk <kbd>Shift</kbd> Run <kbd>Drag</kbd> Look <kbd>M</kbd> Guide <kbd>F</kbd> Follow</div>
      </div>
      <div class="walk-sheet" hidden>
        <section role="dialog" aria-label="Park guide" class="bank">
          <div class="title">Park guide ${button('walkguide', icon('close', 14), 'bad', 'Close guide')}</div>
          <div class="guide-tabs">${button('guidetab:rides', icon('rides', 20) + ' Rides')}${button('guidetab:food', icon('burger', 20) + ' Food & drinks')}${button('guidetab:guests', icon('people', 20) + ' Guests')}</div>
          <div class="guide-body">
            <canvas width="528" height="528" aria-label="Choose a path on the park map"></canvas>
            <div class="destinations"></div>
          </div>
          <div class="guide-hint">Choose a path or entrance to walk there. Steer to take over.</div>
        </section>
      </div>`
    root.append(el)
    this.tab = 'rides'
    this.cash = el.querySelector('.cash b')
    this.needs = el.querySelectorAll('.need')
    this.treat = el.querySelector('.treat')
    this.hint = el.querySelector('.guide-hint')
    this.map = el.querySelector('.walk-map canvas')
    // After a two-finger walk and turn, some browsers send the next tap's
    // touch events without a click. Handle a short tap once on the map button.
    const guideButton = el.querySelector('.walk-map')
    let tapStart
    guideButton.addEventListener(
      'touchstart',
      (e) => {
        tapStart = e.touches.length === 1 ? e.touches[0] : null
      },
      { passive: true },
    )
    guideButton.addEventListener(
      'touchend',
      (e) => {
        const start = tapStart,
          end = e.changedTouches[0]
        tapStart = null
        if (!e.cancelable || !start || start.identifier !== end.identifier || e.touches.length) return
        if (Math.hypot(start.clientX - end.clientX, start.clientY - end.clientY) > 12) return
        e.preventDefault()
        guideButton.click()
      },
      { passive: false },
    )
    this.sheet = el.querySelector('.walk-sheet')
    this.bigMap = el.querySelector('.guide-body canvas')
    this.action = el.querySelector('.walk-action')
    this.list = el.querySelector('.destinations')
    for (const event of ['pointerover', 'focusin'])
      this.list.addEventListener(event, (e) => this.previewRoute?.(e.target.closest('button')))
    for (const event of ['pointerleave', 'focusout'])
      this.list.addEventListener(event, () => this.previewRoute?.())
    this.pause = el.querySelector('[data-act=walkpause]')
    this.stick = el.querySelector('.walk-stick')
    this.keys = new Set()
    this.canvas = canvas
    const lock = el.querySelector('[data-act=mouselook]')
    lock.hidden = !canvas.requestPointerLock
    document.addEventListener('pointerlockchange', () => {
      lock.classList.toggle('on', document.pointerLockElement === canvas)
      if (document.pointerLockElement === canvas && (el.hidden || this.guide)) this.release()
    })
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.reset()
    const move = (e) => {
      if (e.pointerId !== this.stickId) return
      const box = this.stick.getBoundingClientRect(),
        r = box.width * 0.35
      const dx = e.clientX - box.left - box.width / 2,
        dy = e.clientY - box.top - box.height / 2
      const mag = Math.max(r, Math.hypot(dx, dy))
      this.strafe = dx / mag
      this.forward = -dy / mag
      this.fast = Math.hypot(dx, dy) > 1.38 * r
      this.stick.firstChild.style.transform =
        'translate(' + this.strafe * r + 'px,' + -this.forward * r + 'px)'
    }
    this.stick.onpointerdown = (e) => {
      if (this.stickId != null) return
      this.stickId = e.pointerId
      this.stick.setPointerCapture(e.pointerId)
      move(e)
    }
    this.stick.onpointermove = move
    this.stick.onlostpointercapture =
      this.stick.onpointercancel =
      this.stick.onpointerup =
        (e) => {
          if (this.stickId === e.pointerId) this.resetStick()
        }
  }
  release() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  resetStick() {
    this.stickId = null
    this.strafe = this.forward = 0
    this.fast = false
    this.stick.firstChild.style.transform = ''
  }
  reset() {
    this.release()
    this.resetStick()
    this.keys.clear()
    this.sheet.hidden = true
    this.lastAction = null
  }
  get guide() {
    return !this.sheet.hidden
  }
  show(s, net, p, speed, owner, pending, room) {
    this.room = room
    this.el.querySelector('.walk-friends span').textContent = room.ready
      ? 'Friends · ' + room.members.length
      : 'Friends'
    this.s = s
    this.owner = owner
    this.pending = pending
    this.el.hidden = !p
    if (!p) {
      this.reset()
      this.el.classList.remove('photo')
      this.treat.hidden = true
      return
    }
    this.paper = mapBackground(s)
    if (this.playing !== !!speed) {
      this.playing = !!speed
      this.pause.innerHTML = icon(speed ? 'pause' : 'play', 20)
    }
    this.pause.setAttribute('aria-label', speed ? 'Pause park' : 'Resume park')
    if (this.guide) this.fillGuide(net, p)
    this.refresh(net, p)
  }
  open(net, p, tab) {
    this.el.classList.remove('photo')
    const open = !this.guide || tab
    this.reset()
    if (!open) return
    this.tab = tab || 'rides'
    this.sheet.hidden = false
    this.fillGuide(net, p)
    this.list.scrollTop = this.list.parentNode.scrollTop = 0
  }
  fillGuide(net, p) {
    const here = tileOf(p),
      sites = entrances(net),
      food = counters(net),
      people = this.tab === 'guests'
    const points = this.tab === 'food' ? food : [...sites, { name: 'Park entrance', at: [0, 20] }]
    drawGuide(
      this.bigMap,
      this.paper,
      p,
      points.filter((o) => o.ride),
      false,
      this.room.outing.friends,
    )
    for (const btn of this.el.querySelectorAll('.guide-tabs button')) {
      const selected = btn.dataset.act === 'guidetab:' + this.tab
      btn.classList.toggle('on', selected)
      btn.setAttribute('aria-pressed', String(selected))
    }
    const account = passFor(this.s, this.owner) || pocket
    this.hint.textContent = people
      ? 'Pick a guest to see through their eyes. Press F to stop.'
      : this.tab === 'food'
        ? 'Hunger ' +
          account.hunger +
          '% · Thirst ' +
          account.thirst +
          '% · ' +
          money(account.wallet) +
          ' left'
        : 'Choose a path or entrance to walk there. Steer to take over.'
    if (people) {
      const guests = this.s.people
        .filter((g) => !g.job)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
      this.list.innerHTML =
        guests
          .map((g) =>
            this.button(
              'watch:' + g.id,
              '<span>' +
                this.esc(g.name) +
                '</span><small>' +
                this.esc(this.activity(g, net)) +
                '</small>',
              '',
              'Follow ' + g.name,
            ),
          )
          .join('') || '<span>No guests in the park</span>'
    } else {
      const options = points
        .map((item) => ({ ...item, distance: findRoute(net, here, item.at)?.length }))
        .filter((item) => item.distance !== undefined)
        .sort((a, b) => a.distance - b.distance)
      this.list.innerHTML =
        options
          .map(({ name, at, distance, ride, food }) => {
            const price = ride ? (active(ride) ? money(ride.price) : 'Closed') + ' · ' : ''
            return this.button(
              'walkto:' + at.join(',') + ',' + (ride?.id || 0),
              (food ? icon(ride.type, 20) : '') +
                '<span>' +
                this.esc(name) +
                '</span><small>' +
                price +
                (distance ? distance + ' tiles' : 'Here') +
                '</small>',
              '',
              'Walk to ' + name,
            )
          })
          .join('') || '<span>No connected food stands</span>'
    }
    // Preview the chosen walk on the paper map before committing to it.
    this.previewRoute = (btn) => {
      const act = btn?.dataset.act
      const route =
        act?.startsWith('walkto:') &&
        findRoute(net, here, act.slice(7).split(',').slice(0, 2).map(Number))
      drawGuide(
        this.bigMap,
        this.paper,
        route ? { ...p, trip: { steps: route } } : p,
        points.filter((o) => o.ride),
        false,
        this.room.outing.friends,
      )
    }
    this.bigMap.onclick = (e) => {
      const rect = this.bigMap.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * extent * 2
      const z = ((e.clientY - rect.top) / rect.height - 0.5) * extent * 2
      const to = nearestPath(net, x, z)
      if (to) this.go(net, p, to)
    }
  }
  go(net, p, [x, z, id]) {
    const at = [x, z]
    const site = [...entrances(net), ...counters(net)].find(
      (d) => (!id || d.ride.id === id) && key(...d.at) === key(x, z),
    )
    const name = site?.name || (x === 0 && z === 20 ? 'Park entrance' : 'Selected path')
    if (!walkTo(p, net, at, name)) return
    p.friend = null
    p.prefer = site?.ride.id
    this.reset()
    this.refresh(net, p)
  }
  activity(g, net) {
    const b = net.byId[g.target]
    if (g.leaving) return 'Heading home'
    if (!b) return g.wait > 0 ? 'Resting' : 'Exploring'
    if (g.queuing) return 'In line' + (g.position ? ' #' + g.position : '') + ' · ' + b.name
    return (g.seated ? 'Riding · ' : g.wait > 0 ? 'At ' : 'To ') + b.name
  }
  purchase(b, cost) {
    clearTimeout(this.treatTimer)
    this.treat.innerHTML =
      icon(b.type, 66) + '<span>' + this.esc(b.name) + ' · ' + money(cost) + '</span>'
    this.treat.hidden = false
    this.treatTimer = setTimeout(() => (this.treat.hidden = true), 2300)
  }
  refresh(net, p, redraw = true) {
    const s = this.s,
      account = passFor(s, this.owner) || pocket
    const watch = p.watch && s.people.find((g) => g.id === p.watch)
    const person = watch || account
    const friends = this.room.outing.friends
    if (redraw) {
      drawGuide(this.map, this.paper, p, [...entrances(net), ...counters(net)], true, friends)
      this.mapAge = 0
    }
    const stats = [
      person.id,
      person.wallet,
      person.hunger,
      person.thirst,
      !!p.watch,
      !!account.queuing,
      !!p.standby,
    ].join()
    if (this.lastStats !== stats) {
      this.lastStats = stats
      this.cash.textContent = money(person.wallet)
      for (const [i, need] of this.needs.entries()) {
        const n = Math.round(i ? person.thirst : person.hunger)
        need.querySelector('i').style.width = n + '%'
        need.querySelector('i').style.backgroundColor = n > 75 ? '#f46549' : i ? '#56cdf4' : '#ffbe35'
        need.dataset.tip = (i ? 'Thirst ' : 'Hunger ') + n + '% · Find food & drinks'
      }
      this.el.classList.toggle('attached', !!(watch || account.queuing || p.standby))
    }
    const b = net.byId[account.target]
    let html = '',
      queueStatus,
      hint = 'walk'
    const button = this.button,
      esc = this.esc
    if (this.pending) html = '<span>Waiting for host…</span>'
    else if (watch) {
      html =
        '<span><strong>' +
        esc(watch.name) +
        '</strong> · ' +
        esc(this.activity(watch, net)) +
        '</span>' +
        button('unwatch', 'Stop following', 'bad')
      hint = 'watch'
    } else if (account.queuing && b) {
      const st = platform(b, account.board)
      const pos = account.position || 1
      const mates = friends.filter((f) => account.party && f.pass?.party === account.party)
      const label =
        esc(b.name) +
        (b.stops?.length ? ' · Station ' + (account.board + 1) : '') +
        (mates.length ? ' with ' + mates.map((f) => esc(f.name)).join(', ') : '')
      queueStatus =
        'In line ' +
        pos +
        ' / ' +
        st.lineCount +
        ' · ' +
        Math.floor(s.time - account.joined) +
        's · ' +
        money(b.price) +
        ' on boarding'
      html =
        '<span class="queue-info"><strong>' +
        label +
        '</strong><small></small></span>' +
        (!this.playing ? button('walkpause', 'Play', 'good') : '') +
        button('leavequeue', 'Leave line', 'bad')
      hint = 'queue'
    } else if (p.friend) {
      html =
        '<span>Following ' +
        esc(friends.find((f) => f.id === p.friend)?.name || 'friend') +
        '</span>' +
        button('walkstop', 'Stop', 'bad')
    } else if (p.trip)
      html =
        '<span>Walking to ' +
        esc(p.trip.name) +
        '</span>' +
        button('walkstop', 'Stop', 'bad', 'Stop walking')
    else if (p.standby) {
      html =
        '<span>' +
        esc(p.standby.name) +
        ' · Waiting for space</span>' +
        button('walkstop', 'Cancel', 'bad')
      hint = 'queue'
    } else if (this.room.outing.joined) {
      hint = 'party'
    } else if (b && account.wait > 0) {
      html =
        '<span>' +
        esc(b.name) +
        ' · ' +
        (b.type === 'drink' ? 'Drinking' : 'Eating') +
        '</span>' +
        (!this.playing ? button('walkpause', 'Play', 'good') : '')
    } else {
      const site = interaction(s, net, p)
      if (site) {
        const issue = unavailable(s, site, account),
          cost = money(site.ride.price)
        const full = issue === 'Queue full'
        const verb = site.food ? 'Buy ' + esc(site.food) : full ? 'Wait for space' : 'Join queue'
        if (issue && !full) html = '<span>' + esc(site.name) + ' · ' + issue + '</span>'
        else
          html =
            '<span>' +
            esc(site.name) +
            '</span>' +
            button(site.food ? 'buy' : 'board', '<kbd>E</kbd> ' + verb + ' · ' + cost, 'good') +
            (!site.food && friends.length && !this.room.outing.invite
              ? button('group:invite', 'Ride together', 'together')
              : '')
      } else if (atEntrance(p) && account.spent)
        html = button('renew', '<kbd>E</kbd> New visit · ' + money(pocket.wallet), 'good')
    }
    if (hint !== this.hintMode) {
      this.hintMode = hint
      this.el.querySelector('.walk-help').innerHTML =
        hint === 'party'
          ? '<kbd>Drag</kbd> Look around <kbd>P</kbd> Friends'
          : hint === 'walk'
            ? '<kbd>WASD</kbd> Walk <kbd>Shift</kbd> Run <kbd>Drag</kbd> Look <kbd>M</kbd> Guide <kbd>F</kbd> Follow'
            : '<kbd>Drag</kbd> Look around <kbd>Esc</kbd> ' +
              (hint === 'watch' ? 'Stop following' : 'Leave line')
    }
    if (html !== this.lastAction) {
      this.queueStatus = null
      this.lastAction = html
      this.action.hidden = !html
      this.action.innerHTML = html
    }
    // Keep the same leave button under the pointer as the timer ticks.
    if (queueStatus !== this.queueStatus) {
      this.queueStatus = queueStatus
      if (queueStatus) this.action.querySelector('small').textContent = queueStatus
    }
  }
  tick(p, net, dt, dirty) {
    if (this.guide) return false
    const down = (k) => Number(this.keys.has(k))
    const input = {
      forward:
        this.forward + Math.max(down('w'), down('arrowup')) - Math.max(down('s'), down('arrowdown')),
      right: this.strafe + down('d') - down('a'),
      turn: down('arrowright') - down('arrowleft'),
      tilt: down('pageup') - down('pagedown'),
      run: this.fast || down('shift'),
    }
    if (p.watch || p.attached || p.standby) {
      input.forward = input.right = 0
    }
    const before = p.trip
    const moved = walkStep(p, net, input, dt, this.reduced)
    // Keep prompts and interactions immediate, but avoid repainting the tiny
    // guide for subpixel movement on high refresh rate displays.
    this.mapAge += dt
    const moving = moved || dirty
    if (moving || this.moving || before !== p.trip)
      this.refresh(net, p, !moving || this.mapAge >= 1 / 30 || before !== p.trip)
    this.moving = moving
    return moved
  }
}
