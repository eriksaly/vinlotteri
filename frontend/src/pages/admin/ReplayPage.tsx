import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../../api/client'
import type { LotteryInfo, LotteryReplay } from '../../types'
import NavBar from '../../components/NavBar'
import DrawingTab from './DrawingTab'
import { createReplayBackend, type DrawingBackend, type ReplayMode } from './drawingBackend'

// Runs a past lottery's draw again on the real draw screen, for trying out changes to it. The server
// only hands over the lottery as it stood before the draw; the draw itself happens in the browser,
// so nothing is saved and the real lotteries are untouched
export default function ReplayPage() {
  const { lotteryId } = useParams()
  const [replay, setReplay] = useState<LotteryReplay | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<ReplayMode>('recorded')
  const [backend, setBackend] = useState<DrawingBackend | null>(null)
  // Bumped on every restart, so the draw screen starts over from scratch
  const [run, setRun] = useState(0)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    api.get<LotteryReplay>(`/api/admin/lottery/${lotteryId}/replay`)
      .then(r => setReplay(r.data))
      .catch((e: unknown) => setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Fant ikke lotteriet'))
  }, [lotteryId])

  const restart = (r: LotteryReplay, m: ReplayMode) => {
    setBackend(createReplayBackend(r, m))
    setFinished(false)
    setRun(n => n + 1)
  }

  useEffect(() => { if (replay) restart(replay, mode) }, [replay, mode])

  // Memoized, since the draw screen has effects that depend on the lottery
  const lottery = useMemo<LotteryInfo | null>(() => replay && {
    ...replay.lottery,
    status: finished ? 'CLOSED' : 'DRAWING',
    wineCount: replay.lottery.wineCount ?? Math.max(replay.prizes.length, replay.winners.length),
  }, [replay, finished])

  return (
    <div className="page">
      <NavBar />

      <div style={{ background: '#1e3a5f', color: 'white', padding: '1rem 0' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700 }}>🧪 Simulering{replay ? ` av ${replay.lottery.name}` : ''}</span>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', flex: '1 1 12rem' }}>
            Ingenting blir lagret
          </span>
          {replay && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                className={`btn btn-sm ${mode === 'recorded' ? 'btn-gold' : 'btn-outline'}`}
                style={mode === 'recorded' ? undefined : { color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                onClick={() => setMode('recorded')}
              >Samme vinnere</button>
              <button
                className={`btn btn-sm ${mode === 'random' ? 'btn-gold' : 'btn-outline'}`}
                style={mode === 'random' ? undefined : { color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                onClick={() => setMode('random')}
              >Nye vinnere</button>
              <button className="btn btn-outline btn-sm" style={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                onClick={() => restart(replay, mode)}>↺ Start på nytt</button>
            </div>
          )}
        </div>
      </div>

      <div className="page-content">
        <div className="container">
          {error && (
            <div className="card"><div className="card-body" style={{ textAlign: 'center', padding: '2rem' }}>⚠️ {error}</div></div>
          )}
          {!error && !replay && <div style={{ textAlign: 'center', padding: '2rem' }}>Laster...</div>}
          {replay && finished && (
            <div className="card">
              <div className="card-body" style={{ textAlign: 'center', padding: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                <div>🏁 Simuleringen er ferdig.</div>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button className="btn btn-primary" onClick={() => restart(replay, mode)}>↺ Start på nytt</button>
                  <Link to="/statistikk" className="btn btn-outline">Tilbake til Hall of Vino</Link>
                </div>
              </div>
            </div>
          )}
          {replay && backend && !finished && (
            <DrawingTab key={run} lottery={lottery} backend={backend} onLotteryChange={async () => setFinished(true)} />
          )}
        </div>
      </div>
    </div>
  )
}
