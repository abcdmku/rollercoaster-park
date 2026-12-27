import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { RideMix, rideMusic } from '../src/rideAudio.js'
import { newPark, connect } from '../src/park.js'

function setup() {
  const s = newPark('pine')
  const n = connect(s)
  const camera = { matrixWorld: new Matrix4(), position: new Vector3(0, 1, 0) }
  const view = { s, camera, walk: {}, trains: [], cx: 0, cz: 0 }
  const events = []
  const mix = new RideMix((...cue) => events.push(cue))
  const focus = (b) => camera.position.set(b.x, 1, b.z)
  const find = (type) => n.rides.find((b) => b.type === type)
  return { view, mix, events, focus, find }
}

test('music follows the listener and only one open attraction leads the mix', () => {
  const { view, mix, focus, find } = setup()
  assert.equal(rideMusic(find('wheel')), 'off')
  for (const type of ['ship','tea','carousel']) {
    const b = find(type)
    b.running = false
    focus(b)
    mix.update(view,true,true)
    assert.equal(mix.track,type)
    assert.equal(mix.pan,0)
    const level = mix.level
    view.camera.position.x += 3
    mix.update(view,true,true)
    assert(mix.level < level && mix.pan < 0)
    b.open = false
    mix.update(view,true,true)
    assert.notEqual(mix.track,type)
    b.open = true
  }
  const b = find('carousel')
  b.music='off'
  focus(b)
  mix.update(view,true,true)
  assert.notEqual(mix.track,'carousel')
  b.music='tea'
  view.riding=b.id
  mix.update(view,true,true)
  assert.equal(mix.track,'tea')
  mix.update(view,true,false)
  assert.equal(mix.level,0)
  assert.equal(mix.track,'off')
})

function train(family='custom') {
  const {view, mix, events, find} = setup()
  const b = find('rocket')
  b.type = 'custom'
  b.blueprint = { family }
  b.running = true
  b.progress = 0
  view.riding = b.id
  // Other rides in the park add their own faint wind to the mix.
  view.s.objects = [b]
  const frame = {id:'chain',t:{y:0.43}}
  const r = {b,number:0,frames:[frame,frame],train:[{getWorldPosition:(p)=>p.set(0,1,0)}],profile:{speeds:[2.1]},u:0}
  view.trains.push(r)
  const advance = (id,slope,speed) => {
    frame.id=id
    frame.t.y=slope
    r.profile.speeds[0]=speed
    mix.update(view,true,false)
  }
  return {b,view,mix,events,r,advance,c:mix.channels}
}

test('steel trains transition from chain to wind, boost, brake and hold with no repeated one-shots', () => {
  const {b,view,mix,events,advance,c}=train()
  advance('chain',.3,2.1)
  assert(c.chain.level>0 && !c.rush.level)
  const lift = c.coaster.rate
  for(let i=0;i<5;i++)advance('rail',-.6,6.8)
  assert(!c.chain.level && c.rush.level>0 && c.coaster.rate>lift)
  assert.deepEqual(events.map(([name])=>name),['swoop','plunge'])
  advance('boost',0,11)
  advance('boost',0,11)
  assert.equal(events.filter(([name])=>name==='hiss').length,1)
  assert.equal(events.filter(([name])=>name==='cheer').length,1)
  for(let i=0;i<6;i++)advance('block',0,1.45)
  assert.equal(events.filter(([name])=>name==='brakes').length,1)
  b.held=true
  advance('block',0,0)
  assert.equal(c.coaster.level,0)
  mix.update(view,false,false)
  b.held=false
  events.length=0
  advance('rail',-.6,7)
  assert.equal(events.length,0)
  mix.update(view,false,false)
  assert(Object.values(c).every((v)=>!v.level))
})

test('a speeding train sweeps across the listener once in its direction of travel', () => {
  for (const direction of [-1, 1]) {
    const { view, r, advance, events } = train()
    view.riding = null
    let x = -6 * direction
    r.train[0].getWorldPosition = (p) => p.set(x, 1, 1)
    for (let n = 0; n < 40; n++) {
      advance('rail', 0, 6)
      x += direction * 0.3
    }
    assert.deepEqual(events.map(([id]) => id), ['flyby'])
    const [, gain, , center, sweep] = events[0]
    assert(gain > 0.8 && Math.abs(center) < 0.01)
    assert.equal(Math.sign(sweep), direction)
  }
})

test('camera motion, slow cars and riding the train itself do not trigger pass-bys', () => {
  const { view, r, advance, events, b } = train()
  let x = 0
  r.train[0].getWorldPosition = (p) => p.set(x, 1, 0)
  view.riding = null
  for (let i = -6; i <= 6; i++) {
    view.camera.position.x = i
    advance('rail', 0, 7)
  }
  for (const riding of [null, b.id]) {
    view.riding = riding
    for (x = 0; x < 10; x += 0.25) advance('rail', 0, riding ? 7 : 2)
  }
  assert.deepEqual(events, [])
})

test('loop entries trigger a single scream and air rush, with only air during testing', () => {
  for (const testing of [true, false]) {
    const { b, advance, events } = train()
    b.testing = testing
    advance('rail', 0, 8)
    for (const slope of [0.1, 0.9, 0, -0.9, 0]) advance('loop', slope, 8)
    assert.deepEqual(events.map(([id]) => id), testing ? ['swoop'] : ['swoop', 'plunge'])
  }
})

test('timber joints, railway chuffs, departure whistle and splashdown are distinct', () => {
  const wood=train('timber')
  wood.advance('rail',0,5)
  assert(wood.c.timber.level && !wood.c.coaster.level)
  const rail=train('railway')
  rail.b.running=false
  rail.advance('station',0,0)
  rail.b.running=true
  rail.advance('rail',0,2)
  rail.advance('rail',0,2)
  assert(rail.c.steam.level && !rail.c.coaster.level)
  assert.deepEqual(rail.events.map(([id])=>id),['whistle'])
  const water=train('flume')
  water.advance('rail',-.5,5)
  water.advance('rail',0,2)
  water.advance('rail',0,2)
  assert.equal(water.events.filter(([id])=>id==='flume').length,1)
  assert(water.c.channel.level && !water.c.fountain.level && !water.c.coaster.level)
})

test('an off-camera train cannot trigger a false brake as the rider changes seats', () => {
  const {view,mix,events,r,c}=train()
  r.b.type='rocket'
  r.b.extraTrains=[{progress:0,running:false}]
  view.trains.push({...r,number:1,train:[{getWorldPosition:(p)=>p.set(40,1,30)}]})
  mix.update(view,true,true)
  assert.equal(c.chain.pan,0)
  assert(c.chain.level>0)
  view.trainIndex=1
  mix.update(view,true,true)
  assert.equal(events.length,0)
  r.b.open=false
  mix.update(view,true,true)
  assert(!c.chain.level)
})

test('tunes and rides stay audible from the park overview, not only at the gate', () => {
  const { view, mix, find } = setup()
  view.walk = null
  mix.update(view, true, true)
  assert(mix.level > 0.5, 'music in the opening view')
  for (const type of ['carousel', 'ship', 'tea']) {
    const b = find(type)
    view.cx = b.x
    view.cz = b.z
    const fresh = new RideMix(() => {})
    fresh.update(view, true, true)
    assert.equal(fresh.track, type, 'the ride in the middle of the view leads')
    assert(fresh.level >= 0.75)
    assert(fresh.channels[type === 'carousel' ? 'gears' : 'motor'].level > 0.12)
  }
})

test('gears, rotors, winches and pendulums can play together above the plaza fountain', () => {
  const {view, mix, find} = setup()
  view.walk = null
  for (const type of ['wheel', 'swing', 'drop', 'ship']) {
    const b = find(type)
    b.running = true
    b.elapsed = 0.1
  }
  mix.update(view, true, false)
  for (const id of ['gears','rotor','winch','motor']) assert(mix.channels[id].level > 0, id)
  assert(mix.channels.fountain.level < mix.channels.gears.level)
})

test('coaster brakes release once when the train starts', () => {
  const { b, advance, events } = train()
  b.running = false
  advance('station', 0, 0)
  b.running = true
  advance('rail', 0, 2)
  advance('rail', 0, 3)
  assert.deepEqual(events.map(([id]) => id), ['release'])
})
