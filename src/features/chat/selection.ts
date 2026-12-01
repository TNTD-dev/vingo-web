// Dạng selection của luồng V2.3, chưa có trong client sinh từ contract đang ghim.
type Selection = {
  type: 'EVENT' | 'SHOWTIME' | 'ZONE' | 'SEATS'
  ids: string[]
}

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

export function selectionFor(type: string, payload: Record<string, unknown>): Selection | undefined {
  switch (type) {
    case 'eventlist.select':
      return validated('EVENT', [payload.event_id])
    case 'showtimelist.select':
      return validated('SHOWTIME', [payload.showtime_id])
    case 'zonelist.select':
      return validated('ZONE', [payload.zone_id])
    case 'seatmap.select':
      if (
        typeof payload.quantity === 'number' &&
        Number.isInteger(payload.quantity) &&
        payload.quantity > 0 &&
        (payload.seats === undefined || (Array.isArray(payload.seats) && payload.seats.length === 0))
      )
        return validated('ZONE', [payload.zone_id])
      return payload.agent_seats === true ? validated('SEATS', payload.seats) : validated('ZONE', [payload.zone_id])
    default:
      return undefined
  }
}

function validated(type: Selection['type'], values: unknown): Selection | undefined {
  if (!Array.isArray(values) || values.length === 0) return undefined
  const ids = new Set<string>()
  for (const id of values) {
    if (typeof id !== 'string' || !UUID.test(id)) return undefined
    ids.add(id.toLowerCase())
  }
  return { type, ids: [...ids] }
}
