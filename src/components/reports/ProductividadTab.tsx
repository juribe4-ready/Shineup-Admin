import { useEffect, useState } from 'react'
import { C, Card, Err, Loading } from './shared'

const get = async (u: string) => { const r = await fetch(u); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return j }
const h1 = (v: number) => `${v.toFixed(1)} h`
const pct = (a: number, b: number) => (b > 0 ? Math.round(a / b * 100) : 0)

export default function ProductividadTab({ onDebug }: { onDebug?: (d: any) => void }) {
  const [t, setT] = useState<any>(null)
  const [m, setM] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    get('/api/getDashboard?action=commandTree').then(j => { setT(j); onDebug?.({ productividad: j.debug, nota: j.notas }) }).catch(e => setErr(e.message))
    get('/api/getDashboard?action=metas').then(setM).catch(() => {})
  }, [])
  if (err) return <Err msg={err} />
  if (!t) return <Loading on />
  const periods: [string, any][] = [['Hoy (a esta hora)', t.hoy], ['Semana', t.sem], ['Semana pasada (mismos días)', t.semPas], ['Promedio 4 semanas', t.p4w]]
  const metaSS = m?.metas?.traslado_str?.meta ?? null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Card>
        <b style={{ fontSize: 14 }}>¿En qué se va el turno pagado?</b>
        <p style={{ fontSize: 12, color: C.muted, margin: '2px 0 12px' }}>De turno = lo que pagas. Limpiando = dentro de una casa. El resto es traslado, espera y tiempo sin asignar. Datos hasta las {t.nowET}.</p>
        {periods.map(([label, p]) => {
          const s = p.sums; const limp = Math.min(s.limp, s.turno); const rest = Math.max(0, s.turno - limp)
          return (
            <div key={label} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}><b>{label}</b><span style={{ color: C.muted }}>{h1(s.turno)} de turno · Productivo {s.turno > 0 ? pct(s.limp, s.turno) : '—'}% · Ritmo {p.r.ritmo ? Math.round(p.r.ritmo * 100) : '—'}%</span></div>
              <div style={{ display: 'flex', height: 18, borderRadius: 6, overflow: 'hidden', background: '#EEF2F7' }}>
                <div title={`Limpiando ${h1(limp)}`} style={{ width: `${pct(limp, s.turno)}%`, background: C.primary }} />
                <div title={`Traslado, espera y sin asignar ${h1(rest)}`} style={{ width: `${pct(rest, s.turno)}%`, background: '#F59E0B' }} />
              </div>
              <p style={{ fontSize: 11, color: C.muted, marginTop: 2 }}><span style={{ color: C.primary }}>●</span> limpiando {h1(limp)} · <span style={{ color: '#F59E0B' }}>●</span> traslado/espera/sin asignar {h1(rest)}</p>
            </div>
          )
        })}
      </Card>
      <Card>
        <b style={{ fontSize: 14 }}>Traslado entre casas</b>
        <p style={{ fontSize: 12, color: C.muted, margin: '2px 0 10px' }}>Hueco entre el fin de una casa y el inicio de la siguiente del mismo squad. La meta de {metaSS ?? '≤10'} min aplica solo a STR → STR; cuando entra Relleno se mide pero no se penaliza.</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 460 }}>
            <thead><tr>{['', 'STR → STR', 'Todos los tramos', '# tramos'].map(h => <th key={h} style={{ textAlign: h ? 'right' : 'left', fontSize: 10, color: C.muted, padding: 8, background: C.bg, textTransform: 'uppercase' }}>{h}</th>)}</tr></thead>
            <tbody>{periods.map(([label, p]) => {
              const ss = p.r.trasladoSS; const ok = ss !== null && metaSS !== null ? ss <= metaSS : null
              return <tr key={label}><td style={{ padding: 8, borderTop: '1px solid #F1F5F9', fontSize: 12.5 }}>{label}</td>
                <td style={{ padding: 8, borderTop: '1px solid #F1F5F9', textAlign: 'right', fontWeight: 700, color: ok === null ? C.ink : ok ? C.green : C.red }}>{ss === null ? '—' : `${Math.round(ss)} min`}</td>
                <td style={{ padding: 8, borderTop: '1px solid #F1F5F9', textAlign: 'right' }}>{p.r.traslado === null ? '—' : `${Math.round(p.r.traslado)} min`}</td>
                <td style={{ padding: 8, borderTop: '1px solid #F1F5F9', textAlign: 'right', color: C.muted }}>{Math.round(p.sums.nGapAll * (p.k || 1))}</td></tr>
            })}</tbody>
          </table>
        </div>
      </Card>
      <Card>
        <b style={{ fontSize: 14 }}>Relleno vs STR</b>
        <p style={{ fontSize: 12, color: C.muted, margin: '2px 0 10px' }}>Cuánto deja cada segmento por hora disponible (ingreso de terminadas ÷ horas limpiando).</p>
        {(() => {
          const g = t.sem.sums.s2 || {}
          const z = { ing: 0, limp: 0, n: 0 }
          return <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{(['STR', 'Relleno'] as const).map(k => { const x = g[k] || z; return (
            <div key={k} style={{ flex: 1, minWidth: 140, border: `1px solid ${C.border}`, borderRadius: 10, padding: '8px 12px' }}>
              <p style={{ fontSize: 11, color: C.muted }}>{k} · semana</p>
              <p style={{ fontSize: 20, fontWeight: 700 }}>{x.limp > 0 ? `$${(x.ing / x.limp).toFixed(0)}/HH` : '—'}</p>
              <p style={{ fontSize: 11, color: C.muted }}>${Math.round(x.ing).toLocaleString('en-US')} · {x.n} limpiezas · {h1(x.limp)}</p>
            </div>) })}</div>
        })()}
        <p style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>Si el Relleno deja más que $0 por una hora que de otro modo está pagada y vacía, mejora el margen aunque su $/HH sea menor.</p>
      </Card>
    </div>
  )
}
