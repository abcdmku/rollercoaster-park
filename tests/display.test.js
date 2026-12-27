import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameBudget, pixelBudget, softwareRenderer } from '../src/display.js'

function run(budget, frames, ms = 16, active = true) {
  let now = budget.last || 0
  for (let i = 0; i < frames; i++) budget.observe((now += ms), active)
}

test('Auto drops detail for sustained slow frames and restores it conservatively', () => {
  const budget = new FrameBudget()
  run(budget, 35, 35)
  assert.equal(budget.tier, 1)
  run(budget, 35, 35)
  assert.equal(budget.tier, 2)
  run(budget, 500)
  assert.equal(budget.tier, 2)
  run(budget, 80)
  assert.equal(budget.tier, 1)
  run(budget, 600)
  assert.equal(budget.tier, 0)
})

test('Auto ignores an isolated stutter, pauses and tab switches', () => {
  const budget = new FrameBudget()
  for (let i = 0; i < 10; i++) {
    run(budget, 20)
    run(budget, 2, 150)
    run(budget, 1, 9000)
    run(budget, 100, 50, false)
  }
  assert.equal(budget.tier, 0)
})

test('Auto takes a faster path through severe stalls and backs off failed recovery', () => {
  const budget = new FrameBudget()
  run(budget, 11, 650)
  assert.equal(budget.tier, 2)
  let now = 8000
  for (let i = 0; i < 580; i++) budget.observe((now += 16), true)
  assert.equal(budget.tier, 1)
  for (let i = 0; i < 40; i++) budget.observe((now += 35), true)
  assert.equal(budget.tier, 2)
  for (let i = 0; i < 600; i++) budget.observe((now += 16), true)
  assert.equal(budget.tier, 2)
})

test('Auto responds within a short, slow camera drag and ignores a single missed frame', () => {
  const budget = new FrameBudget()
  let now = 0
  for (let i = 0; i < 12; i++) budget.observe((now += 33), true, true)
  assert.equal(budget.tier, 0)
  budget.observe((now += 16), true, true)
  budget.observe((now += 100), true, true)
  assert.equal(budget.tier, 0)
  for (let i = 0; i < 8; i++) budget.observe((now += 33), true, true)
  assert.equal(budget.tier, 1)
})

test('known software renderers start smaller and explicit modes stay pinned', () => {
  const match = (s) =>
    softwareRenderer({
      getContext: () => ({ getExtension: () => ({}), getParameter: () => s }),
    })
  assert.equal(match('ANGLE SwiftShader Device (Subzero)'), true)
  assert.equal(match('ANGLE AMD Radeon'), false)
  const budget = new FrameBudget(true)
  assert.equal(pixelBudget(budget.tier), 768 * 432)
  budget.select('full')
  run(budget, 200, 60)
  assert.equal(budget.tier, 0)
  budget.select('auto')
  assert.equal(budget.tier, 4)
  const fast = new FrameBudget()
  fast.select('fast')
  run(fast, 1000)
  assert.equal(pixelBudget(fast.tier), 1280 * 720)
})
