import { goods, money, DAY, clamp, active } from './park.js'
import {
  projectRate,
  projectName,
  projects,
  funding,
  available,
  campaigns,
  campaignActive,
  goalText,
} from './management.js'
import { capacity, carCount, ratings, runTime, patrons } from './operations.js'
import { familyOf } from './families.js'
import {
  markers,
  vehicles,
  count,
  trainLimit,
  clearAhead,
  stationHeight,
  span,
  gap,
  routeLength,
} from './blocks.js'

function gauge(amount) {
  return '<div class="progress"><div style="width:' + clamp(100 * amount, 0, 100) + '%"></div></div>'
}
function graph(profile) {
  const plot = (arr, col) => {
    const max = Math.max(...arr, 0.1)
    return (
      '<polyline fill="none" stroke="' +
      col +
      '" stroke-width="1.8" points="' +
      Array.from(
        { length: 151 },
        (_, i) =>
          i * 2 + ',' + (74 - (67 * arr[Math.round((i * (arr.length - 1)) / 150)]) / max).toFixed(1),
      ).join(' ') +
      '"/>'
    )
  }
  return (
    '<div class="chart"><svg viewBox="0 0 300 78" role="img" aria-label="Relative elevation and speed over one lap"><path d="M0 18H300 M0 37H300 M0 56H300 M0 74H300 M75 0V78 M150 0V78 M225 0V78" stroke="#36576b"/>' +
    plot(profile.heights, '#ffde71') +
    plot(profile.speeds, '#7ce5fa') +
    '</svg><div><span>Height</span> · Speed over one lap</div></div>'
  )
}
export function windows(ui) {
  const {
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
  } = ui

  function lab(s) {
    const { target: id, done, budget, progress } = s.lab
    let html = ''
    if (id) {
      const value = progress[id] || 0,
        max = projects[id][1]
      html +=
        '<div class="ridehead">' +
        (goods[id] || ['timber', 'flume', 'railway'].includes(id) ? imageFor(id) : icon('list', 46)) +
        '<div><b>' +
        projectName(id) +
        '</b><p>' +
        Math.floor((value / max) * 100) +
        '% complete</p></div></div>' +
        gauge(value / max) +
        hint(projects[id][2]) +
        field(
          'Research funding',
          buttons(
            [
              [0, 'Off'],
              [1, 'Low'],
              [2, 'Normal'],
              [3, 'High'],
            ],
            budget,
            'budget',
          ) +
            row('Daily cost', money(funding[budget])) +
            row(
              'Time left',
              !budget
                ? 'Paused'
                : s.mode !== 'free' && s.cash < funding[budget]
                  ? 'Needs cash'
                  : Math.ceil((max - value) / projectRate[budget]) + ' days',
            ),
        ) +
        head('Choose a project') +
        list(
          Object.keys(projects)
            .filter((pid) => !available(s, pid))
            .map((pid) =>
              button(
                'project:' + pid,
                projectName(pid) +
                  '<small>' +
                  ((progress[pid] || 0) + ' / ' + projects[pid][1]) +
                  '</small>',
                id === pid ? 'full on' : 'full',
              ),
            ),
        ) +
        hint('Changing projects keeps the work already done.')
    } else html += inset('Research complete. Every attraction and upgrade is available.')
    html +=
      head('Available · ' + done.length) +
      done.map((pid) => row(projectName(pid), '✓')).join('') +
      bar(button('tool:rides', 'New ride'), button('finance', 'Finances'))
    return html
  }
  function marketing(s, net, ad) {
    const c = s.campaign
    let html = ''
    if (c) {
      html = field(
        campaigns[c.kind][0],
        row(
          'Duration',
          campaignActive(s) ? Math.ceil((c.end - s.time) / DAY) + ' days left' : 'Completed',
        ) +
          row('Campaign cost', money(c.cost)) +
          row('Arrivals during campaign', c.arrivals) +
          (c.target ? row('Vouchers redeemed', c.redeemed) : ''),
      )
      if (campaignActive(s))
        return html + hint(campaigns[c.kind][2]) + bar(button('finance', 'Finances'))
    }
    const [name, cost, desc] = campaigns[ad.kind]
    html +=
      head('New campaign') +
      list(
        Object.entries(campaigns).map(([id, [name, cost]]) =>
          button(
            'adkind:' + id,
            name + '<small>' + money(cost) + ' / day</small>',
            ad.kind === id ? 'full on' : 'full',
          ),
        ),
      ) +
      hint(desc) +
      field(
        'Duration',
        buttons(
          [3, 7, 14, 28].map((d) => [d, d + ' days']),
          ad.days,
          'addays',
        ),
      )
    if (['ticket', 'snack'].includes(ad.kind)) {
      const options = net.places.filter((b) => !!goods[b.type].thrill === (ad.kind === 'ticket'))
      html +=
        head('Choose a destination') +
        list(
          options.map((b) =>
            button('adtarget:' + b.id, esc(b.name), b.id === ad.target ? 'full on' : 'full'),
          ),
        )
      if (!options.length) html += hint('Open a destination before running this offer.')
    }
    return (
      html +
      bar(button('finance', 'Back'), button('launchad', 'Start · ' + money(cost * ad.days), 'good'))
    )
  }
  function scenario(config) {
    const label = config.goal === 'sales' ? money(config.target) : config.target
    return (
      field(
        'Park name',
        '<input id="parkname" maxlength="26" aria-label="Park name" value="' + esc(config.name) + '">',
      ) +
      field(
        'Starting map',
        buttons(
          [
            ['free', 'Meadow'],
            ['lake', 'Lake'],
            ['pier', 'Pier'],
          ],
          config.map,
          'basepark',
        ) +
          hint(
            {
              free: 'Flat land with an entrance and access road.',
              lake: 'A wooded lake with a small trading plaza.',
              pier: 'A lively waterfront with five working rides.',
            }[config.map],
          ),
      ) +
      field(
        'Objective',
        buttons(
          [
            ['attendance', 'Guests'],
            ['sales', 'Sales'],
            ['coasters', 'Tracks'],
            ['rating', 'Rating'],
          ],
          config.goal,
          'objective',
        ) +
          meter('goalvalue', 'Target', label) +
          meter('days', 'Deadline', config.days + ' days'),
      ) +
      field(
        'Starting conditions',
        meter('grant', 'Cash', money(config.cash)) +
          buttons(
            [
              [false, 'All rides'],
              [true, 'Research rides'],
            ],
            config.research,
            'progression',
          ),
      ) +
      inset(goalText({ challenge: config })) +
      bar(button('new', 'Back'), button('createpark', 'Start scenario', 'good'))
    )
  }
  function blockBoard(s, b) {
    const lines = markers(b),
      fleet = vehicles(b)
    const enabled = !!(active(b) || b.testing)
    let strip =
      '<div class="track-strip">' +
      lines
        .map(
          (line, i) =>
            '<span style="left:' +
            line.u * 100 +
            '%;width:' +
            gap(lines, i) * 100 +
            '%" class="' +
            (clearAhead(b, i) ? 'free' : 'busy') +
            '"></span>',
        )
        .join('') +
      fleet
        .map((t, i) => '<b style="left:' + (t.progress || 0) * 100 + '%">' + (i + 1) + '</b>')
        .join('') +
      '</div>'
    const trains = fleet
      .map((t, i) => {
        const riders = patrons(s).filter(
          (p) => p.target === b.id && p.seated && (p.train || 0) === i,
        ).length
        const state = !enabled
          ? 'Stopped'
          : t.held
            ? 'Red signal'
            : !t.running
              ? 'Station ' + ((t.dock || 0) + 1)
              : Math.round((t.progress || 0) * 100) + '% around'
        return bar(
          button(
            'ride:' + i,
            'Train ' + (i + 1) + ' · ' + state + ' · ' + riders + ' aboard',
            t.held ? 'bad' : '',
          ),
        )
      })
      .join('')
    const list = lines
      .map((m, i) => {
        const free = clearAhead(b, i)
        const label = m.brake
          ? 'Block brake ' + m.brake
          : 'Station ' + (m.station + 1) + (stationHeight(b, m.station) < 0 ? ' ↓' : '')
        return bar(
          button(
            'signal:' + i,
            '<span class="lamp ' +
              (free && enabled ? 'clear' : '') +
              '"></span>' +
              label +
              ' · ' +
              (gap(lines, i) * routeLength(b)).toFixed(1) +
              ' m · ' +
              (free ? 'Clear' : 'Occupied'),
          ),
        )
      })
      .join('')
    return (
      head('Train positions') +
      strip +
      trains +
      hint('Select a train to ride or a signal to locate it. Each light protects the section ahead.') +
      head('Signals in route order') +
      list +
      bar(button('rideTab:ops', 'Operations'), button('rideTab:summary', 'Ride'))
    )
  }
  function operations(b, train) {
    const g = goods[b.type],
      r = ratings(b, g)
    const adjustable = !!train && familyOf(b) !== 'flume'
    const phase = b.broken
      ? 'Out of service'
      : b.testing
        ? 'Testing'
        : !active(b)
          ? 'Stopped'
          : b.running
            ? 'In motion'
            : 'Boarding'
    let html =
      (b.open || b.testing ? hint('Close the ride to change vehicles, speed or duration.') : '') +
      (train
        ? field(
            'Train service',
            meter(
              'trains',
              familyOf(b) === 'flume' ? 'Boats' : 'Trains',
              count(b) + ' / ' + trainLimit(b),
            ) +
              row(
                'Sections',
                markers(b).length + ' · ' + markers(b).filter((m) => m.brake).length + ' brakes',
              ) +
              (trainLimit(b) === 1
                ? hint(
                    markers(b).length < 3
                      ? 'For two trains, build at least three sections using stations or block brakes.'
                      : 'Leave more than ' +
                          span(b).toFixed(1) +
                          ' m between signals or use fewer cars.',
                  )
                : hint('One section stays free. Trains wait at red signals.')) +
              (markers(b).length > 1 ? bar(button('rideTab:blocks', 'Block signals')) : ''),
          )
        : '') +
      field(
        'Dispatch · ' + phase,
        row('Capacity', capacity(b, g) + ' guests') +
          (adjustable ? meter('cars', 'Cars', carCount(b)) : '') +
          (b.stops?.length
            ? row('Service', 'All stations')
            : meter('laps', train ? 'Laps per trip' : 'Cycles', b.laps || 1)) +
          buttons(
            [
              [0, 'Gentle'],
              [1, 'Normal'],
              [2, 'Fast'],
            ],
            b.pace ?? 1,
            'pace',
          ) +
          row('Trip time', runTime(b, g).toFixed(1) + ' s'),
      ) +
      field(
        'Minimum load',
        buttons(
          [
            [0, 'Any'],
            [0.5, 'Half'],
            [1, 'Full'],
          ],
          b.minLoad ?? 0,
          'minload',
        ) + meter('maxwait', 'Max. station wait', (b.maxWait ?? 3) + ' s'),
      ) +
      field(
        'Inspection interval',
        buttons(
          [
            [0, 'As needed'],
            [3, '3 days'],
            [7, 'Weekly'],
            [14, '14 days'],
          ],
          b.inspect || 0,
          'inspect',
        ) +
          row('Condition', Math.round(b.condition) + '%') +
          bar(button('repair', 'Service $75')),
      ) +
      head('Operating report') +
      row('Dispatches', b.dispatches || 0) +
      row('Intensity', r.intensity.toFixed(1) + ' / 10') +
      row('Nausea', r.nausea.toFixed(1) + ' / 10')
    if (train) html += row('Length', train.length.toFixed(1) + ' m') + graph(train.profile)
    if (b.metrics) html += row('Largest drop', b.metrics.drop.toFixed(1) + ' m')
    html += row('Test run', b.tested ? 'Passed' : b.testing ? 'In progress' : 'Not tested')
    if (b.tested && b.testTime) html += row('Measured duration', b.testTime.toFixed(1) + ' s')
    if (b.tested && b.maxSpeed) html += row('Peak test speed', (b.maxSpeed * 3.6).toFixed(1) + ' km/h')
    return html
  }
  function summary(s, kind) {
    const crowd = s.people.filter((p) => !p.job)
    const groups = new Map()
    for (let p of crowd) {
      let value =
        kind === 'thought'
          ? p.thought || 'Just arrived'
          : p.queuing
            ? 'Waiting in line'
            : p.seated
              ? 'On a ride'
              : p.leaving
                ? 'Leaving'
                : p.resting
                  ? 'Finding a bench'
                  : p.target
                    ? 'Heading to a destination'
                    : 'Exploring'
      groups.set(value, (groups.get(value) || 0) + 1)
    }
    return (
      buttons(
        [
          ['thought', 'Thoughts'],
          ['action', 'Activities'],
        ],
        kind,
        'census',
      ) +
      head('Current guests · ' + crowd.length) +
      [...groups]
        .sort((a, b) => b[1] - a[1])
        .map(([t, n]) => row(esc(t), n) + gauge(n / crowd.length))
        .join('') +
      bar(button('guests', 'Guest list'), button('overview', 'Park information'))
    )
  }
  return { lab, marketing, scenario, operations, summary, blockBoard }
}
