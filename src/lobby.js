import { memberRows } from './company.js'
export function lobby(coop, { esc, field, bar, button, hint, inset, row, walking }) {
  let html = row('Connection', coop.lan ? 'Local network' : 'Same browser')
  if (!coop.code) {
    html +=
      field(
        'Player name',
        '<input id="playername" maxlength="18" aria-label="Player name" value="' + esc(coop.name) + '">',
      ) +
      bar(button('hostroom', 'Host this park', 'good')) +
      hint(
        coop.lan
          ? 'Other players can open this server address on your network and enter the code.'
          : 'Open this game in another tab of the same browser to join. For other devices use the LAN server included with the source.',
      ) +
      field(
        'Join another park',
        '<form id="joinroom" class="row"><input id="roomcode" aria-label="Room code" placeholder="Room code" maxlength="6" required autocomplete="off"><button class="key" type="submit">Join</button></form>',
      ) +
      hint(
        'Build together with up to 8 trusted players. The host runs the clock. Everyone shares the budget and a single track draft.',
      )
  } else if (!coop.ready) {
    html += inset('Connecting to ' + esc(coop.code) + '…') + bar(button('leaveroom', 'Cancel'))
  } else {
    html +=
      field('Invite code', '<div class="room-code">' + esc(coop.code) + '</div>') +
      '<div class="room-people">' +
      memberRows(coop, { esc, button }) +
      '</div>' +
      bar(button(walking ? 'close' : 'walk', walking ? 'Back to walk' : 'Walk with friends', 'good')) +
      hint('At a ride entrance, choose Ride together. Your friends can join and walk to the gate.') +
      field(
        'Chat',
        inset(
          coop.history.map(({ name, text }) => '<b>' + esc(name) + '</b> ' + esc(text)).join('<br>') ||
            'Say hello to your crew.',
        ) +
          '<form id="chat" class="row"><input maxlength="120" aria-label="Message" autocomplete="off" placeholder="Message" required><button class="key" type="submit">Send</button></form>',
      ) +
      bar(
        ...(walking ? [] : [button('close', 'Back to park', 'good')]),
        button('leaveroom', coop.host ? 'End session' : 'Keep copy and leave', 'bad'),
      ) +
      (coop.host
        ? hint('Keep this window open for everyone to keep playing.')
        : bar(button('returnpark', 'Leave and return to my park')))
  }
  return html
}
