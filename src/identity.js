export const gameName = 'Rollercoaster Park'
export const gameId = 'rollercoaster-park'

// Compatibility with parks saved before the rename. This name is used only
// to recognise existing data. Never overwrite a newer slot or erase the old one.
const previous = 'Pinecrest'
export function parkName(park) {
  return park.mode === 'pine' && park.name === previous + ' Park' ? gameName : park.name
}

export function readSetting(key, storage = localStorage) {
  const saved = storage.getItem(key)
  if (saved !== null) return saved
  const old = storage.getItem(previous.toLowerCase() + key.slice(gameId.length))
  if (old !== null) {
    try {
      storage.setItem(key, old)
    } catch {
      // Storage may be almost full. The previous copy is still readable.
    }
  }
  return old
}
