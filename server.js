import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'

// The relay only serves the built game and connects browsers in the same room.
// All simulation and save data lives in the players' browsers.
export function createRelay() {
  const rooms = new Map()
  const html = readFileSync(new URL('./dist/Rollercoaster-Park.html', import.meta.url), 'utf8').replace(
    '<body>',
    '<body data-network="lan">',
  )
  const http = createServer((req, res) => {
    if (req.url !== '/' || req.method !== 'GET') {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    })
    res.end(html)
  })
  const relay = new WebSocketServer({
    noServer: true,
    maxPayload: 8500000,
    perMessageDeflate: { threshold: 2048 },
  })
  http.on('upgrade', (req, stream, head) => {
    if (req.url !== '/coop' || req.headers.origin !== 'http://' + req.headers.host) {
      stream.destroy()
      return
    }
    relay.handleUpgrade(req, stream, head, (ws) => relay.emit('connection', ws))
  })
  const deliver = (ws, packet) => {
    if (ws.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 12000000) {
      ws.terminate()
      return
    }
    ws.send(JSON.stringify(packet))
  }
  relay.on('connection', (ws) => {
    const id = randomUUID()
    let room,
      code,
      alive = true
    const heartbeat = setInterval(() => {
      if (!alive || !room) return ws.terminate()
      alive = false
      ws.ping()
    }, 20000)
    ws.on('pong', () => {
      alive = true
    })
    ws.on('error', () => ws.terminate())
    ws.on('message', (raw, binary) => {
      try {
        if (binary) throw Error()
        const m = JSON.parse(raw.toString())
        if (!room) {
          if (!['host', 'join'].includes(m.k) || !/^[A-Z2-9]{6}$/.test(m.code)) throw Error()
          code = m.code
          if (m.k === 'host') {
            if (rooms.has(code)) return ws.close(4001, 'Room already exists')
            rooms.set(code, { host: ws, clients: new Map() })
          }
          room = rooms.get(code)
          if (!room) return ws.close(4002, 'Room not found')
          if (room.clients.size >= 8) return ws.close(4003, 'Room is full')
          room.clients.set(id, ws)
          deliver(ws, { k: 'ready', id })
          return
        }
        if (room.host === ws) {
          if (!['state', 'roster', 'chat', 'end', 'clock', 'location', 'outing'].includes(m.k))
            throw Error()
          for (const [peer, dest] of room.clients)
            if (ws !== dest && (!m.to || m.to === peer)) deliver(dest, m)
        } else {
          if (!['hello', 'edit', 'visit', 'chat', 'alive', 'leave', 'pose', 'together'].includes(m.k))
            throw Error()
          deliver(room.host, { ...m, from: id })
        }
      } catch {
        ws.close(4000, 'Invalid packet')
      }
    })
    ws.on('close', () => {
      clearInterval(heartbeat)
      if (!room || !room.clients.delete(id)) return
      if (room.host === ws) {
        rooms.delete(code)
        for (const peer of room.clients.values()) peer.close(4004, 'Host left')
      } else deliver(room.host, { k: 'leave', from: id })
    })
  })
  return http
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4175)
  createRelay().listen(port, '0.0.0.0', () => {
    console.log('Rollercoaster Park co-op • trusted networks only')
    console.log('Play on this computer at http://localhost:' + port + '/')
    for (const nic of Object.values(networkInterfaces()).flat())
      if (nic.family === 'IPv4' && !nic.internal)
        console.log('Invite players on this network to http://' + nic.address + ':' + port + '/')
  })
}
