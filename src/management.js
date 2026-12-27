import { goods, pay, DAY, notice, money } from './park.js'
import { families } from './families.js'

export const projects = {
  timber: ['Wooden Coaster', 7, 'Build a banked wooden roller coaster.'],
  planes: ['Cloud Racers', 4, 'Build a family ride with eight soaring biplanes.'],
  flume: ['Log Flume', 6, 'Build open water channels, lift hills and splash drops.'],
  orbit: ['Star Pendulum', 5, 'Build a swinging, spinning thrill ride.'],
  railway: ['Mini Railway', 6, 'Run a scenic steam train around the park.'],
  lookout: ['Vista Tower', 4, 'Build a rotating observation deck.'],
  longevity: ['Preventive maintenance', 8, 'Reduce daily wear on every ride by 30%.'],
  kitchen: ['Kitchen training', 6, 'Lower the supply cost of each shop sale by $1.'],
  signage: ['Wayfinding signs', 5, 'Guests walk 15% faster on paths.'],
}
export const funding = [0, 15, 35, 75]
export const projectRate = [0, 0.5, 1, 2]
export const projectName = (id) => projects[id][0]
export const available = (s, id) => !s.lab || !Object.hasOwn(projects, id) || s.lab.done.includes(id)
export const benefit = (s, id) => !!s.lab?.done.includes(id)
export function newLab(locked) {
  const done = locked ? [] : Object.keys(projects).filter((id) => goods[id] || families[id])
  return { done, progress: {}, target: locked ? 'timber' : 'longevity', budget: locked ? 2 : 0 }
}
export const campaigns = {
  poster: ['Local posters', 45, 'Raise arrivals by 35%.'],
  radio: ['Radio spots', 85, 'Raise arrivals by 80%.'],
  gate: ['Half-price entry', 25, 'Bring in more visitors at half the park fee.'],
  ticket: ['Ride vouchers', 38, 'Draw visitors to a ride with one free trip.'],
  snack: ['Meal vouchers', 28, 'Promote one shop with a free purchase.'],
}
export const campaignActive = (s) => s.campaign && s.campaign.end > s.time
export function advertise(s, kind, days, target = 0) {
  if (campaignActive(s)) throw Error('A campaign is already running')
  if (!Object.hasOwn(campaigns, kind) || ![3, 7, 14, 28].includes(days)) throw Error('Unknown campaign')
  if (['ticket', 'snack'].includes(kind)) {
    const b = s.objects.find((o) => o.id === target)
    if (!b?.access || !b.open || b.broken || !!goods[b.type].thrill !== (kind === 'ticket'))
      throw Error('Choose an open destination')
  } else target = 0
  const cost = days * campaigns[kind][1]
  if (s.mode !== 'free' && cost > s.cash) throw Error('Not enough cash')
  pay(s, -cost)
  s.campaign = { kind, target, end: s.time + DAY * days, arrivals: 0, redeemed: 0, cost }
  notice(s, campaigns[kind][0] + ' campaign started.')
}
export const drawRate = (s) =>
  campaignActive(s)
    ? { poster: 1.35, radio: 1.8, gate: 1.65, ticket: 1.52, snack: 1.4 }[s.campaign.kind]
    : 1
export function welcomeGuest(s, p) {
  const c = campaignActive(s) && s.campaign
  if (c) {
    c.arrivals++
    if (c.target) {
      p.voucher = c.target
      p.campaignEnd = c.end
    }
  }
  const amount = c?.kind === 'gate' ? Math.floor(s.fee / 2) : s.fee
  p.spent = amount
  p.wallet -= amount
  s.arrivals++
  pay(s, amount, 'gates')
}
export function dailyManagement(s) {
  let lab = s.lab
  if (lab?.target && lab.budget) {
    const id = lab.target,
      cost = funding[lab.budget]
    if (s.mode === 'free' || s.cash >= cost) {
      pay(s, -cost)
      lab.progress[id] = (lab.progress[id] || 0) + projectRate[lab.budget]
      if (lab.progress[id] >= projects[id][1]) {
        lab.done.push(id)
        notice(s, 'Research complete · ' + projectName(id))
        lab.target = Object.keys(projects).find((k) => !available(s, k)) || ''
        if (!lab.target) lab.budget = 0
      }
    } else if (!lab.paused) notice(s, 'Research paused. More cash is needed.')
    lab.paused = s.mode !== 'free' && s.cash < cost
  }
  if (s.campaign && !campaignActive(s) && !s.campaign.finished) {
    s.campaign.finished = true
    notice(s, campaigns[s.campaign.kind][0] + ' ended with ' + s.campaign.arrivals + ' arrivals.')
  }
}
export const objectives = {
  attendance: ['Guests', 350, 50, 50, 650],
  sales: ['Sales', 25000, 5000, 5000, 250000],
  coasters: ['Different track systems', 3, 1, 1, 4],
  rating: ['Park rating', 4.5, 0.1, 3, 5],
}
export function score(s) {
  const key = s.challenge?.goal
  if (key === 'attendance') return s.guests
  if (key === 'sales') return s.sales
  if (key === 'rating') return +s.rating.toFixed(1)
  if (key === 'coasters')
    return new Set(
      s.objects
        .filter((b) => b.blueprint && b.open && b.access && !b.broken)
        .map((b) => b.blueprint.family || 'custom'),
    ).size
  return 0
}
export function goalText(s) {
  let c = s.challenge
  if (!c) return ''
  const messages = {
    attendance: 'Host ' + c.target + ' guests at once',
    sales: 'Earn ' + money(c.target) + ' in sales',
    coasters: 'Open ' + c.target + ' different custom track systems',
    rating: 'Achieve ' + c.target + ' stars with 100 or more guests',
  }
  return messages[c.goal] + ' within ' + c.days + ' days.'
}
export function checkGoal(s, day) {
  if (s.goal || s.mode === 'free') return
  const c = s.challenge
  let success = c
    ? score(s) >= c.target && (c.goal !== 'rating' || s.guests >= 100)
    : s.mode === 'pine'
      ? s.guests >= 400 && s.rating >= 4.5
      : s.sales >= 20000
  if (success) {
    s.goal = 1
    notice(s, 'Goal reached! You earned a $5,000 bonus.')
    pay(s, 5000)
  } else if (c ? s.time >= c.days * DAY : day >= 360) {
    s.goal = -1
    notice(s, 'Deadline passed. Keep building in free play.')
  }
}
export const stockCost = (b) => ({ burger: 2, drink: 1, ice: 1, gift: 3, balloons: 1 })[b.type] || 0
export const priceFor = (b, p) => (p.voucher === b.id ? 0 : b.price)
export const patrolCovers = (p, x, z) =>
  !p.patrol || Math.max(Math.abs(p.patrol.x - x), Math.abs(p.patrol.z - z)) <= p.patrol.radius
export function serviceDue(s, b) {
  return (
    b.broken || b.condition < 48 || (b.inspect && s.time - (b.lastInspection || 0) >= DAY * b.inspect)
  )
}
