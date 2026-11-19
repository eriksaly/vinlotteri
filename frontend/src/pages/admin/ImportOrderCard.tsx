import { useState } from 'react'
import api from '../../api/client'
import type { VinmonopoletProduct } from '../../types'

const DEPOSIT_CODE = '9999981' // "Pant" — not a product

interface Row {
  code: string
  name: string
  quantity: number
  product: VinmonopoletProduct | null // null = not found at Vinmonopolet
}

// Lines like "5972301 A.D. Coutelas Origin' Brut 1 STK à 419,90 NOK"; Pant and other lines are ignored
export function parseOrder(text: string): { code: string; name: string; quantity: number }[] {
  const byCode = new Map<string, { code: string; name: string; quantity: number }>()
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d{6,8})\s+(.+?)\s+(\d+)\s+STK\b/i)
    if (!m || m[1] === DEPOSIT_CODE) continue
    const quantity = parseInt(m[3], 10)
    const existing = byCode.get(m[1])
    if (existing) existing.quantity += quantity
    else byCode.set(m[1], { code: m[1], name: m[2].trim(), quantity })
  }
  return [...byCode.values()]
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// Vinmonopolet rate-limits us (429 + Retry-After), so lookups are paced one at a time and a 429 is waited out.
// Only a 404 means the product doesn't exist; anything else is retried.
async function lookup(code: string, onWait: (seconds: number) => void): Promise<VinmonopoletProduct | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const r = await api.get<VinmonopoletProduct>(`/api/admin/inventory/lookup?code=${encodeURIComponent(code)}`)
      return r.data.code === code ? r.data : null
    } catch (e: unknown) {
      const res = (e as { response?: { status?: number; headers?: Record<string, string> } })?.response
      if (res?.status === 404) return null
      if (res?.status === 429) {
        const wait = (parseInt(res.headers?.['retry-after'] ?? '', 10) || 60) + 1
        for (let s = wait; s > 0; s--) { onWait(s); await sleep(1000) }
        onWait(0)
      } else {
        await sleep(1000 * (attempt + 1))
      }
    }
  }
  return null
}

export default function ImportOrderCard({ onImported, onToast }: {
  onImported: () => void | Promise<void>
  onToast: (msg: string, ok: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [saving, setSaving] = useState(false)

  const reset = () => { setText(''); setRows(null); setProgress(null) }

  const [waitSeconds, setWaitSeconds] = useState(0)

  const analyze = async () => {
    const parsed = parseOrder(text)
    if (parsed.length === 0) { onToast('Fant ingen varelinjer i teksten', false); return }
    const result: Row[] = []
    setProgress({ done: 0, total: parsed.length })
    for (const p of parsed) {
      result.push({ ...p, product: await lookup(p.code, setWaitSeconds) })
      setProgress({ done: result.length, total: parsed.length })
      await sleep(400)
    }
    setRows(result)
    setProgress(null)
  }

  const found = rows?.filter(r => r.product) ?? []
  const missing = rows?.filter(r => !r.product) ?? []

  const save = async () => {
    setSaving(true)
    try {
      await api.post('/api/admin/inventory/bulk', {
        items: found.map(r => ({
          vinmonopoletCode: r.code,
          name: r.product!.name,
          price: r.product!.price ?? 0,
          category: r.product!.category,
          quantity: r.quantity,
          country: r.product!.country,
        })),
      })
      onToast(`${found.length} produkter (${found.reduce((s, r) => s + r.quantity, 0)} flasker) lagt til`, true)
      reset()
      setOpen(false)
      await onImported()
    } catch (e: unknown) {
      onToast((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Feil ved lagring', false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Importer fra ordrebekreftelse</span>
        <button className="btn btn-primary btn-sm" onClick={() => { setOpen(v => !v); if (open) reset() }}>
          {open ? '✕ Lukk' : 'Lim inn ordre'}
        </button>
      </div>
      {open && (
        <div className="card-body">
          {rows === null ? (
            <>
              <textarea
                className="form-control"
                rows={8}
                style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}
                placeholder="Lim inn e-posten fra Vinmonopolet her. Linjer som «5972301 Navn 1 STK à 419,90 NOK» brukes, pant hoppes over."
                value={text}
                onChange={e => setText(e.target.value)}
                disabled={progress !== null}
              />
              <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <button className="btn btn-primary btn-sm" onClick={analyze} disabled={progress !== null || !text.trim()}>
                  {progress !== null ? `⏳ Henter produkter… ${progress.done}/${progress.total} – ${progress.total - progress.done} igjen${waitSeconds > 0 ? ` – Vinmonopolet ber oss vente ${waitSeconds}s` : ''}` : '🔍 Les ordre'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ marginBottom: '0.75rem', fontSize: '0.9rem' }}>
                {found.length} produkter ({found.reduce((s, r) => s + r.quantity, 0)} flasker) klare til å legges til.
              </div>
              {missing.length > 0 && (
                <div style={{ marginBottom: '0.75rem', color: 'var(--error)', fontSize: '0.85rem' }}>
                  Ikke funnet hos Vinmonopolet (legges ikke til, bruk «+ Legg til» manuelt):
                  <ul style={{ margin: '0.25rem 0 0 1.25rem' }}>
                    {missing.map(r => <li key={r.code}>#{r.code} {r.name} ×{r.quantity}</li>)}
                  </ul>
                </div>
              )}
              <div style={{ maxHeight: 360, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                <table className="table" style={{ margin: 0 }}>
                  <thead>
                    <tr><th>Varenr</th><th>Navn</th><th>Kategori</th><th>Land</th><th style={{ width: 80 }}>Antall</th><th /></tr>
                  </thead>
                  <tbody>
                    {found.map(r => (
                      <tr key={r.code}>
                        <td style={{ fontFamily: 'monospace' }}>{r.code}</td>
                        <td>{r.product!.name}</td>
                        <td>{r.product!.category}</td>
                        <td>{r.product!.country}</td>
                        <td>
                          <input
                            className="form-control" type="number" min={1} style={{ width: 70 }} value={r.quantity}
                            onChange={e => {
                              const q = Math.max(1, parseInt(e.target.value, 10) || 1)
                              setRows(rs => rs && rs.map(x => x.code === r.code ? { ...x, quantity: q } : x))
                            }}
                          />
                        </td>
                        <td>
                          <button className="btn btn-sm" title="Fjern" aria-label={`Fjern ${r.product!.name}`}
                            onClick={() => setRows(rs => rs && rs.filter(x => x.code !== r.code))}>✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem' }}>
                <button className="btn btn-primary btn-sm" onClick={save} disabled={saving || found.length === 0}>
                  {saving ? '⏳ Lagrer…' : `+ Legg til ${found.length} produkter`}
                </button>
                <button className="btn btn-sm" onClick={() => setRows(null)} disabled={saving}>Tilbake</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
