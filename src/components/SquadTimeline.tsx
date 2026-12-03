import { useEffect, useMemo, useState } from 'react'
import { squadTravel, fmtMin, TCl } from './travel'

const C = { ink: '#0F172A', slate: '#475569', muted: '#94A3B8', border: '#E2E8F0', bg: '#F8FAFC', white: '#FFFFFF', green: '#047857', red: '#B91C1C', amber: '#B45309', primary: '#6366F1' }
const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

export default function SquadTimeline({ date }: { date: string }) {
  const [cleanings, setCleanings] = useState<any[]>([])
  const [shifts, setShifts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let alive = true; setLoading(true)
    const load = () => fetch(`/api/getDashboard?date=${date}`).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) { setCleanings(j.cleanings || []); setShifts(j.shifts || []) } }).catch(() => {}).finally(() => alive && setLoading(false))
    load(); const iv = setInterval(load, 120000)
    return () => { alive = false; clearInterval(iv) }
  }, [date])

  const base = useMemo(() => squadTravel(cleanings as TCl[], now), [cleanings, now])
  // Casas programadas que aún no inician (barra rayada) + turno pagado de cada squad (fondo)
  const rows = useMemo(() => {
    const byKey: Record<string, any> = {}
    for (const r of base) byKey[r.key] = { ...r, planned: [] as { s: number; e: number; label: string; late: boolean }[] }
    for (const c of cleanings) {
      if (c.startTime || c.status === 'Cancelled' || !c.scheduledTime || !c.estimatedEndTime) continue
      const ids = (c.laborStaff || []).map((x: any) => x.id).sort(); if (!ids.length) continue
      const key = ids.join('+')
      const row = byKey[key] || (byKey[key] = { key, label: (c.laborStaff || []).map((x: any) => (x.name || '').split(' ')[0]).join(' + '), segs: [], cleanMs: 0, travelMs: 0, trips: [], planned: [] })
      const s = new Date(c.scheduledTime).getTime(), e = new Date(c.estimatedEndTime).getTime()
      row.planned.push({ s: Math.max(s, now > s ? now : s), e: Math.max(e, now > s ? now + (e - s) : e), label: c.propertyText || 'Casa', late: now - s > 15 * 60000 })
    }
    for (const row of Object.values(byKey)) {
      const ids = row.key.split('+')
      const mine = shifts.filter((x: any) => ids.includes(x.staffId))
      row.shiftS = mine.length ? Math.min(...mine.map((x: any) => new Date(x.start).getTime())) : null
      row.shiftE = mine.length ? Math.max(...mine.map((x: any) => x.end ? new Date(x.end).getTime() : now)) : null
      row.planned.sort((a: any, b: any) => a.s - b.s)
      row.projEnd = row.planned.length ? row.planned[row.planned.length - 1].e : null
    }
    return Object.values(byKey).sort((a: any, b: any) => (a.segs[0]?.s ?? a.planned[0]?.s ?? 0) - (b.segs[0]?.s ?? b.planned[0]?.s ?? 0)) as any[]
  }, [base, cleanings, shifts, now])
  const lateList = useMemo(() => cleanings.filter((c: any) => {
    if (!c.scheduledTime || c.status === 'Cancelled') return false
    const sch = new Date(c.scheduledTime).getTime()
    return c.startTime ? new Date(c.startTime).getTime() - sch > 15 * 60000 : c.status !== 'Done' && now - sch > 15 * 60000
  }), [cleanings, now])
  const range = useMemo(() => {
    if (!rows.length) return null
    const pts: number[] = []
    for (const r of rows) { if (r.segs.length) { pts.push(r.segs[0].s, r.segs[r.segs.length - 1].e) } for (const p of r.planned) pts.push(p.s, p.e); if (r.shiftS) pts.push(r.shiftS); if (r.shiftE) pts.push(r.shiftE) }
    if (date === new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) pts.push(now)
    const s = Math.min(...pts), e = Math.max(...pts)
    const pad = 20 * 60000; return { s: s - pad, e: Math.max(e + pad, s + 3 * 3600000) }
  }, [rows, now, date])
  const trips = rows.flatMap(r => r.trips)
  const travel = rows.reduce((t, r) => t + r.travelMs, 0), clean = rows.reduce((t, r) => t + r.cleanMs, 0)
  const avg = trips.length ? travel / trips.length : 0
  const pct = clean + travel > 0 ? Math.round(travel / (clean + travel) * 100) : 0
  const col: Record<string, string> = { clean: C.primary, travel: '#F59E0B' }
  const box: React.CSSProperties = { background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px' }
  const Tile = ({ l, v, s, c }: { l: string; v: string; s?: string; c?: string }) => <div style={{ ...box, padding: '10px 14px' }}><p style={{ fontSize: 12, color: '#64748B' }}>{l}</p><p style={{ fontSize: 22, fontWeight: 700, color: c || C.ink, letterSpacing: '-0.02em' }}>{loading ? '…' : v}</p>{s && <p style={{ fontSize: 11, color: C.muted }}>{s}</p>}</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <Tile l="Traslado promedio" v={trips.length ? fmtMin(avg) : '—'} s={`entre casas · meta V/TO ~5 min`} c={avg > 15 * 60000 ? C.red : avg > 8 * 60000 ? C.amber : C.green} />
        <Tile l="Tiempo en traslados" v={trips.length ? `${pct}%` : '—'} s="de limpiando + traslado" c={pct > 20 ? C.amber : C.ink} />
        <Tile l="Traslados hoy" v={String(trips.length)} s={fmtMin(travel) + ' en total'} />
      </div>
      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          <b style={{ fontSize: 14 }}>Línea de tiempo por squad</b>
          <span style={{ fontSize: 11, color: C.muted }}><span style={{ color: col.clean }}>●</span> limpiando · <span style={{ color: col.travel }}>●</span> traslado · <span style={{ color: '#9AA7DB' }}>▮</span> turno pagado · <span style={{ color: C.primary }}>┅</span> programada · <span style={{ color: C.red }}>|</span> ahora</span>
        </div>
        {lateList.length > 0 && <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '8px 12px', marginBottom: 10, fontSize: 12, color: '#991B1B' }}><b>{lateList.length} con retraso (&gt; 15 min vs hora programada):</b> {lateList.map((c: any) => c.propertyText).slice(0, 6).join(' · ')}</div>}
        {loading && !rows.length && <p style={{ fontSize: 13, color: C.muted }}>Cargando…</p>}
        {!loading && !rows.length && <p style={{ fontSize: 13, color: C.muted }}>No hay limpiezas con cleaners asignados este día.</p>}
        {range && (
          <>
            {rows.map(r => {
              const span = range.e - range.s
              return (
                <div key={r.key} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                    <b style={{ fontSize: 13 }}>{r.label}</b>
                    <span style={{ fontSize: 11, color: C.muted }}>{r.trips.length ? `${r.trips.length} traslado${r.trips.length > 1 ? 's' : ''} · ${fmtMin(r.travelMs)}` : 'sin traslados aún'} · {fmtMin(r.cleanMs)} limpiando</span>
                  </div>
                  <div style={{ position: 'relative', height: 26, borderRadius: 8, background: '#EEF2F7', overflow: 'hidden' }}>
                    {r.shiftS && <div title={`Turno pagado ${hm(r.shiftS)}–${hm(r.shiftE)}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(r.shiftS - range.s) / span * 100}%`, width: `${Math.max(0, (r.shiftE - r.shiftS) / span * 100)}%`, background: '#DDE3F5' }} />}
                    {r.planned.map((g: any, i: number) => <div key={'p' + i} title={`Programada · ${g.label} · ${hm(g.s)}–${hm(g.e)}${g.late ? ' · ya va tarde' : ''}`} style={{ position: 'absolute', top: 3, bottom: 3, left: `${(g.s - range.s) / span * 100}%`, width: `${Math.max(0.6, (g.e - g.s) / span * 100)}%`, border: `1.5px dashed ${g.late ? C.red : C.primary}`, borderRadius: 5, boxSizing: 'border-box', fontSize: 10, color: g.late ? C.red : C.primary, padding: '0 4px', overflow: 'hidden', whiteSpace: 'nowrap', lineHeight: '17px' }}>{g.label}</div>)}
                    {r.segs.map((g: any, i: number) => (
                      <div key={i} title={`${g.kind === 'clean' ? g.label : 'Traslado'} · ${hm(g.s)}–${hm(g.e)} (${fmtMin(g.e - g.s)})`}
                        style={{ position: 'absolute', left: `${(g.s - range.s) / span * 100}%`, width: `${Math.max(0.6, (g.e - g.s) / span * 100)}%`, top: 0, bottom: 0, background: col[g.kind], opacity: g.open ? .75 : 1, color: g.kind === 'clean' ? '#fff' : '#7C2D12', fontSize: 10, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {g.kind === 'clean' ? g.label : fmtMin(g.e - g.s)}
                      </div>
                    ))}
                    {date === new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) && <div title="Ahora" style={{ position: 'absolute', top: 0, bottom: 0, width: 2, background: C.red, left: `${Math.min(100, Math.max(0, (now - range.s) / span * 100))}%` }} />}
                  </div>
                  {r.projEnd && <p style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Termina el día ≈ {hm(r.projEnd)} · {r.planned.length} casa{r.planned.length > 1 ? 's' : ''} por hacer</p>}
                </div>
              )
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: C.muted }}><span>{hm(range.s)}</span><span>{hm((range.s + range.e) / 2)}</span><span>{hm(range.e)}</span></div>
            <div style={{ overflowX: 'auto', marginTop: 10 }}>
              <table style={{ width: '100%', minWidth: 420, borderCollapse: 'collapse' }}>
                <thead><tr>{['Squad', 'Traslados', 'Total', 'Promedio', 'Más largo'].map(h => <th key={h} style={{ textAlign: 'left', fontSize: 10, color: C.muted, padding: 8, background: C.bg, textTransform: 'uppercase', letterSpacing: '.04em' }}>{h}</th>)}</tr></thead>
                <tbody>{rows.map(r => { const a = r.trips.length ? r.travelMs / r.trips.length : 0; const mx = r.trips.slice().sort((x: any, y: any) => y.ms - x.ms)[0]
                  return <tr key={r.key}><td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5 }}>{r.label}</td><td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5 }}>{r.trips.length}</td><td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5 }}>{fmtMin(r.travelMs)}</td>
                    <td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5, color: a > 15 * 60000 ? C.red : a > 8 * 60000 ? C.amber : C.green }}>{r.trips.length ? fmtMin(a) : '—'}</td>
                    <td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5 }}>{mx ? `${fmtMin(mx.ms)} · ${mx.from} → ${mx.to}` : '—'}</td></tr> })}</tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
