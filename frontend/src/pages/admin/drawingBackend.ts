import api from '../../api/client'
import type { Buyer, DrawResult, LotteryPrize, LotteryReplay, Winner } from '../../types'

// Everything the draw screen asks of the server. The real one runs the current lottery's draw;
// a replay runs a past lottery's draw in memory, so nothing is saved
export interface DrawingBackend {
  load(): Promise<{ winners: Winner[]; buyers: Buyer[]; prizes: LotteryPrize[] }>
  startDrawing(wineCount: number): Promise<void>
  draw(): Promise<DrawResult>
  finish(): Promise<void>
  // Asked before finishing the lottery
  finishPrompt: string
}

export const apiBackend: DrawingBackend = {
  async load() {
    const [w, b, p] = await Promise.all([
      api.get<Winner[]>('/api/admin/winners'),
      api.get<Buyer[]>('/api/admin/buyers'),
      api.get<LotteryPrize[]>('/api/admin/lottery/current/prizes'),
    ])
    return { winners: w.data, buyers: b.data, prizes: p.data }
  },
  async startDrawing(wineCount) {
    await api.post('/api/admin/lottery/start-drawing', { wineCount })
  },
  async draw() {
    return (await api.post<DrawResult>('/api/admin/lottery/draw')).data
  },
  async finish() {
    await api.post('/api/admin/lottery/finish')
  },
  finishPrompt: 'Avslutte lotteriet? Statistikken blir offentlig tilgjengelig.',
}

// 'recorded' draws the same tickets as the real draw did, in the same order; 'random' draws anew
export type ReplayMode = 'recorded' | 'random'

// Replays a past lottery's draw in memory, behaving like the server does during a draw: won tickets
// leave the buyers (and the wheel), and each prize is marked won as its winner is drawn
export function createReplayBackend(replay: LotteryReplay, mode: ReplayMode): DrawingBackend {
  const participants = new Map(replay.buyers.map(b => [b.participant.id, b.participant]))
  let remaining = replay.buyers.flatMap(b => b.ticketNumbers.map(ticketNumber => ({ ticketNumber, participantId: b.participant.id })))
  let prizes = replay.prizes.map(p => ({ ...p, winnerId: null as number | null }))
  const winners: Winner[] = []

  const buyers = (): Buyer[] => {
    const total = remaining.length
    const byParticipant = new Map<number, number[]>()
    for (const t of remaining) byParticipant.set(t.participantId, [...(byParticipant.get(t.participantId) ?? []), t.ticketNumber])
    return [...byParticipant].map(([id, ticketNumbers]) => ({
      participant: participants.get(id)!,
      ticketCount: ticketNumbers.length,
      ticketPercentage: total > 0 ? ticketNumbers.length / total * 100 : 0,
      ticketNumbers: ticketNumbers.sort((a, b) => a - b),
    })).sort((a, b) => a.participant.tag.localeCompare(b.participant.tag))
  }

  return {
    async load() {
      return { winners: [...winners], buyers: buyers(), prizes }
    },
    async startDrawing() {
      // A replay starts out drawing
    },
    async draw() {
      if (remaining.length === 0) throw { response: { data: { message: 'Ingen gjenværende lodd' } } }
      const position = winners.length + 1
      const recorded = mode === 'recorded' ? replay.winners.find(w => w.position === position) : undefined
      // Falls back to a random ticket past the recorded winners, e.g. when the real draw ended early
      const ticket = (recorded && remaining.find(t => t.ticketNumber === recorded.ticketNumber))
        ?? remaining[Math.floor(Math.random() * remaining.length)]
      remaining = remaining.filter(t => t !== ticket)

      // The server puts the saved winner's id here. A replay saves nothing, so it uses a negative id
      // that can't match a real winner
      prizes = prizes.map(p => p.position === position ? { ...p, winnerId: -position } : p)
      const prize = prizes.find(p => p.position === position) ?? null
      const participant = participants.get(ticket.participantId)!
      const winner: Winner = {
        position,
        ticketNumber: ticket.ticketNumber,
        participantId: participant.id,
        participantName: participant.name,
        participantTag: participant.tag,
        drawnAt: new Date().toISOString(),
        prize,
      }
      winners.push(winner)
      return { winner, remainingTickets: remaining.length, prize }
    },
    async finish() {
      // Nothing to save
    },
    finishPrompt: 'Avslutte simuleringen? Ingenting blir lagret.',
  }
}
