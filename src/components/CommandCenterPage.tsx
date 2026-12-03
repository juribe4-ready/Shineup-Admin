import { Fragment, useEffect, useMemo, useState } from 'react'
import { squadTravel, fmtMin } from './travel'

const C = { primary: '#6366F1', ink: '#0F172A', slate: '#475569', muted: '#94A3B8', border: '#E2E8F0', bg: '#F8FAFC', white: '#FFFFFF', green: '#059669', red: '#DC2626', amber: '#B45309', greenBg: '#ECFDF5', redBg: '#FEF2F2', amberBg: '#FFFBEB' }
const card: React.CSSProperties = { background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px' }
const money = (n: number) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US')
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA') }
const isoWeek = (d: string) => { const x = new Date(d + 'T12:00:00Z'); const day = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - day + 3); const y = x.getUTCFullYear(); const j = new Date(Date.UTC(y, 0, 4)); return 1 + Math.round(((x.getTime() - j.getTime()) / 86400000 - 3 + ((j.getUTCDay() + 6) % 7)) / 7) }
const jget = async (url: string) => { try { const r = await fetch(url); return r.ok ? await r.json() : null } catch { return null } }
const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

type Kind = 'h' | 'pct' | '$' | 'min'
type Row = { fx?: [string, string, string, string]; key: string; label: string; tip: string; kind: Kind; dir: 'up' | 'down' | null; lvl: 0 | 1; get: (p: any) => number | null; meta?: string; group?: string }
const S = (k: string) => (p: any) => p?.sums?.[k] ?? null
const R = (k: string) => (p: any) => p?.r?.[k] ?? null
const ROWS: Row[] = [
  { group: 'HORAS · de dónde sale todo', key: 'disp', label: 'Disponible', tip: 'Horas de cleaners desde que abrió cada turno (máx. 8 h)', kind: 'h', dir: null, lvl: 0, get: S('disp') },
  { key: 'turno', label: 'De turno', tip: 'Horas pagadas: de Inicio a Fin en Turnos', kind: 'h', dir: null, lvl: 1, get: S('turno') },
  { key: 'limp', label: 'Limpiando', tip: 'Horas-persona dentro de una casa (Start→End × cleaners)', kind: 'h', dir: 'up', lvl: 1, get: S('limp') },
  { key: 'std', label: 'Estándar', tip: 'Horas que “debía” tomar lo ya terminado (Labor de la propiedad)', kind: 'h', dir: null, lvl: 1, get: S('std') },
  { group: 'RATIOS · qué tan bien las usas', fx: ['De turno','Disponible','turno','disp'], key: 'util', label: 'Utilización', tip: 'De turno ÷ Disponible — ¿pagas turno completo?', kind: 'pct', dir: 'up', lvl: 0, get: R('util'), meta: 'utilizacion' },
  { fx: ['Limpiando','Disponible','limp','disp'], key: 'carga', label: 'Carga', tip: 'Limpiando ÷ Disponible — ¿llenaste las horas?', kind: 'pct', dir: 'up', lvl: 0, get: R('carga'), meta: 'carga' },
  { fx: ['Limpiando','De turno','limp','turno'], key: 'productivo', label: 'Productivo', tip: 'Limpiando ÷ De turno — del turno pagado, cuánto es limpieza', kind: 'pct', dir: 'up', lvl: 1, get: R('productivo'), meta: 'productivo' },
  { fx: ['Limpiando (terminadas)','Estándar','limpStd','std'], key: 'ritmo', label: 'Ritmo', tip: 'Limpiando ÷ Estándar — 100% = a tiempo; más = más lento', kind: 'pct', dir: 'down', lvl: 1, get: R('ritmo'), meta: 'ritmo' },
  { key: 'trasSS', label: 'Traslado STR→STR', tip: 'Hueco entre dos casas STR seguidas del mismo squad', kind: 'min', dir: 'down', lvl: 1, get: R('trasladoSS'), meta: 'traslado_str' },
  { group: 'PRECIO · cuánto cobras por hora', fx: ['Ingreso (terminadas)','Estándar','ingStd','std'], key: 'phhs', label: 'Precio por HH estándar', tip: 'Ingreso ÷ Estándar — lo que cobras, sin culpar al ritmo', kind: '$', dir: 'up', lvl: 0, get: R('precioHHStd') },
  { fx: ['Ingreso (terminadas)','Limpiando (terminadas)','revDone','limpDone'], key: 'revhh', label: 'Revenue / HH', tip: 'Ingreso ÷ Limpiando — North Star', kind: '$', dir: 'up', lvl: 1, get: R('revHH'), meta: 'rev_hh' },
  { group: 'DINERO · lo que queda', key: 'ing', label: 'Ingreso', tip: 'Price de limpiezas Done hasta esta hora', kind: '$', dir: 'up', lvl: 0, get: S('ingreso') },
  { key: 'labor', label: 'Labor', tip: 'Σ horas de turno × Cost/Hour de cada cleaner, hasta esta hora', kind: '$', dir: 'down', lvl: 1, get: S('labor') },
  { key: 'margen', label: 'Margen', tip: 'Ingreso − Labor', kind: '$', dir: 'up', lvl: 0, get: R('margen') },
  { fx: ['Ingreso','Disponible','ingreso','disp'], key: 'revpah', label: 'Ingreso por hora disponible', tip: 'Ingreso ÷ Disponible (revPAH)', kind: '$', dir: 'up', lvl: 1, get: R('revPAH') },
  { fx: ['Margen','Disponible','margen','disp'], key: 'mpah', label: 'Margen por hora disponible', tip: 'Margen ÷ Disponible', kind: '$', dir: 'up', lvl: 1, get: R('margenPAH') },
]

const numTxt = (p: any, r: Row) => {
  if (!p || !r.fx) return null
  const g = (k: string) => k === 'margen' ? p.sums.ingreso - p.sums.labor : p.sums[k]
  const a = g(r.fx[2]), b = g(r.fx[3]); const money$ = ['ingStd', 'revDone', 'ingreso', 'margen'].includes(r.fx[2])
  const f = (v: number, d: boolean) => d ? `$${Math.round(v).toLocaleString('en-US')}` : `${v.toFixed(1)} h`
  return `${f(a, money$)} ÷ ${f(b, ['ingStd', 'revDone', 'ingreso', 'margen'].includes(r.fx[3]))}`.replace(/(\d) h ÷/, '$1 ÷')
}
const fmtV = (v: number | null, k: Kind, p = false) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  if (k === 'pct') return `${Math.round(v * 100)}%`
  if (k === 'h') return `${v.toFixed(1)} h`
  if (k === 'min') return `${Math.round(v)} min`
  return v >= 1000 || v <= -1000 || p ? money(v) : `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(v > 100 || v < -100 ? 0 : 2)}`
}
const delta = (a: number | null, b: number | null, k: Kind, dir: Row['dir']) => {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) return { t: '', c: C.muted }
  const d = a - b
  const t = k === 'pct' ? `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d * 100))} pp` : k === 'min' ? `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d))}m` : b !== 0 ? `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d / Math.abs(b) * 100))}%` : ''
  const flat = k === 'pct' ? Math.abs(d) < 0.01 : Math.abs(d) < Math.abs(b) * 0.03
  const good = dir === null || flat ? null : (dir === 'up') === (d > 0)
  return { t, c: good === null ? C.muted : good ? C.green : C.red }
}

function Spark({ vals, kind }: { vals: (number | null)[]; kind: Kind }) {
  const v = vals.filter((x): x is number => x !== null && Number.isFinite(x))
  if (v.length < 2) return <span style={{ color: C.muted, fontSize: 11 }}>—</span>
  const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1
  const pts = vals.map((x, i) => x === null ? null : `${(i * 56 / (vals.length - 1)).toFixed(1)},${(20 - (x - mn) / r * 18).toFixed(1)}`).filter(Boolean).join(' ')
  const last = vals[vals.length - 1]
  return <span title={vals.map(x => fmtV(x, kind)).join(' · ')}><svg width="60" height="22"><polyline fill="none" stroke={C.primary} strokeWidth="1.6" points={pts} />{last !== null && <circle cx="56" cy={(20 - (last - mn) / r * 18)} r="2.4" fill={C.primary} />}</svg></span>
}

export default function CommandCenterPage({ onNavigate }: { onNavigate?: (p: any) => void }) {
  const T = today()
  const [tree, setTree] = useState<any>(null)
  const [metas, setMetas] = useState<any>(null)
  const [day, setDay] = useState<any>(null)
  const [owed, setOwed] = useState<any>(null)
  const [inc, setInc] = useState<number | null>(null)
  const [notion, setNotion] = useState<any>(null)
  const [showDebug, setShowDebug] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [tick, setTick] = useState(0)
  const [treeErr, setTreeErr] = useState<string | null>(null)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 300000); return () => clearInterval(t) }, [])

  // Todo en paralelo: la pantalla se pinta ya y cada bloque entra cuando llega su dato
  useEffect(() => {
    jget('/api/getDashboard?action=commandTree').then(j => { if (j?.error) { setTreeErr(j.error); setTree(null) } else if (j) { setTreeErr(null); setTree(j) } else setTreeErr('sin respuesta del servidor') })
    jget('/api/getDashboard?action=metas').then(setMetas)
    jget(`/api/getDashboard?date=${T}`).then(setDay)
    jget(`/api/getReports?type=billing&dateFrom=${addDays(T, -60)}&dateTo=${T}`).then(setOwed)
    jget('/api/getDashboard?action=notion').then(j => setNotion(j || { error: 'sin respuesta' }))
    jget('/api/getReports?type=incidents').then(j => setInc(Array.isArray(j) ? j.filter((x: any) => x.creationDate && new Date(x.creationDate).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === T).length : null))
  }, [tick])

  const cleanings: any[] = day?.cleanings || []
  const rows = useMemo(() => squadTravel(cleanings, now), [cleanings, now])
  const late = cleanings.filter(c => {
    if (!c.scheduledTime) return false
    const sch = new Date(c.scheduledTime).getTime()
    if (c.startTime) return new Date(c.startTime).getTime() - sch > 15 * 60000
    return c.status !== 'Done' && now - sch > 15 * 60000
  })
  const noCleaners = cleanings.filter(c => !(c.laborStaff || []).length && c.status !== 'Done')
  const go = (p: string) => onNavigate && onNavigate(p)
  const link: React.CSSProperties = { fontSize: 11, color: C.primary, cursor: 'pointer', background: 'none', border: 'none', padding: 0, fontWeight: 600 }
  const sec: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: C.muted, letterSpacing: '.05em', textTransform: 'uppercase', margin: '4px 2px -2px' }

  const metaOf = (r: Row) => { const m = r.meta && metas?.metas?.[r.meta]; if (!m || m.meta === null || m.meta === undefined) return null; return { v: r.kind === 'pct' ? m.meta / 100 : m.meta, dir: m.dir as 'up' | 'down' } }
  const pill = (v: number | null, r: Row) => {
    const m = metaOf(r); if (v === null || !m) return null
    const ok = m.dir === 'up' ? v >= m.v : v <= m.v; const near = Math.abs(v - m.v) <= Math.abs(m.v) * 0.1
    return ok ? { bg: C.greenBg, c: C.green } : near ? { bg: C.amberBg, c: C.amber } : { bg: C.redBg, c: C.red }
  }

  const hoy = tree?.hoy, sem = tree?.sem
  const hI = hoy?.sums?.ingreso ?? null, hL = hoy?.sums?.labor ?? null
  const Hero = ({ label, v, c, sub }: { label: string; v: string; c: string; sub: string }) => (
    <div style={card}><p style={{ fontSize: 12, color: '#64748B' }}>{label}</p><p style={{ fontSize: 26, fontWeight: 700, color: c, letterSpacing: '-0.02em' }}>{v}</p><p style={{ fontSize: 11, color: C.muted }}>{sub}</p></div>
  )
  const td: React.CSSProperties = { padding: '7px 10px', borderTop: '1px solid #F1F5F9', fontSize: 13, whiteSpace: 'nowrap', textAlign: 'right' }
  const th: React.CSSProperties = { padding: '8px 10px', fontSize: 10, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '.04em', background: C.bg, textAlign: 'right', whiteSpace: 'nowrap' }

  // mezcla por segmento (ingreso de hoy y de la semana)
  const mix = (p: any) => { const g = p?.sums?.seg; if (!g) return null; const t = g.STR.ing + g.Relleno.ing + g.Deep.ing; return t > 0 ? { STR: g.STR.ing / t, Relleno: g.Relleno.ing / t, Deep: g.Deep.ing / t } : null }
  const MixBar = ({ label, m }: { label: string; m: ReturnType<typeof mix> }) => (
    <div style={{ flex: 1, minWidth: 220 }}>
      <p style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>{label}</p>
      {!m ? <p style={{ fontSize: 12, color: C.muted }}>sin ingreso aún</p> : <>
        <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', background: '#EEF2F7' }}>
          <div style={{ width: `${m.STR * 100}%`, background: C.primary }} /><div style={{ width: `${m.Deep * 100}%`, background: '#8B5CF6' }} /><div style={{ width: `${m.Relleno * 100}%`, background: '#F59E0B' }} />
        </div>
        <p style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>STR {Math.round(m.STR * 100)}% · Deep {Math.round(m.Deep * 100)}% · Relleno {Math.round(m.Relleno * 100)}%{metas?.metas?.mix_str?.meta ? ` · meta STR ${metas.metas.mix_str.meta}%` : ''}</p></>}
    </div>
  )

  // mini línea de tiempo por squad (la versión completa está en Monitoring)
  const span = useMemo(() => { if (!rows.length) return null; const s = Math.min(...rows.map(r => r.segs[0].s)), e = Math.max(...rows.map(r => r.segs[r.segs.length - 1].e, now)); return { s: s - 15 * 60000, e: Math.max(e + 15 * 60000, s + 3 * 3600000) } }, [rows, now])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, color: '#64748B' }}>Hoy {new Date(T + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} · semana W{isoWeek(T)}{tree ? ` · datos a las ${tree.nowET} (hora de Columbus)` : ''}</span>
        <button onClick={() => setTick(t => t + 1)} style={{ ...link, marginLeft: 'auto' }}>Actualizar</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <Hero label="Ingreso hoy" v={tree ? money(hI) : '…'} c={C.primary} sub="limpiezas terminadas hasta ahora" />
        <Hero label="Labor hoy" v={tree ? (hoy.sums.turno > 0 ? money(hL) : '—') : '…'} c={C.red} sub={tree ? `${hoy.sums.turno.toFixed(1)} h de turno × tarifa de cada cleaner` : ''} />
        <Hero label="Margen hoy" v={tree ? (hoy.sums.turno > 0 ? (hI - hL >= 0 ? '+' : '') + money(hI - hL) : '—') : '…'} c={hI - hL >= 0 ? C.green : C.red} sub="ingreso − labor, a esta hora" />
        <Hero label="Margen semana" v={tree ? (sem.sums.turno > 0 ? money(sem.sums.ingreso - sem.sums.labor) : '—') : '…'} c={C.green} sub={tree?.semPas ? `semana pasada a esta hora ${money(tree.semPas.sums.ingreso - tree.semPas.sums.labor)}` : ''} />
      </div>

      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px 8px', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline' }}>
          <b style={{ fontSize: 14 }}>Cómo se arma el día</b>
          <span style={{ fontSize: 11, color: C.muted }}>horas → ratios → precio → dinero · todo “a la hora de ahora”: los días de comparación se cortan a la misma hora del reloj</span>
        </div>
        {treeErr && <p style={{ padding: '0 16px 12px', fontSize: 12, color: C.red }}>No se pudo calcular: {treeErr}</p>}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 760 }}>
            <thead><tr>
              <th style={{ ...th, textAlign: 'left', position: 'sticky', left: 0, zIndex: 1 }}> </th>
              <th style={{ ...th, color: C.primary }}>Hoy</th><th style={th}>vs prom 4 {new Date(T + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' })}</th>
              <th style={{ ...th, color: C.primary, borderLeft: '1px solid #E2E8F0' }}>Semana</th><th style={th}>vs sem. pasada</th><th style={th}>vs prom 4 sem.</th>
              <th style={{ ...th, borderLeft: '1px solid #E2E8F0' }}>Meta</th><th style={th}>5 semanas</th>
            </tr></thead>
            <tbody>
              {ROWS.map(r => {
                const a = tree ? r.get(tree.hoy) : null, b = tree ? r.get(tree.p4d) : null
                const w = tree ? r.get(tree.sem) : null, wp = tree ? r.get(tree.semPas) : null, w4 = tree ? r.get(tree.p4w) : null
                const dA = delta(a, b, r.kind, r.dir), dB = delta(w, wp, r.kind, r.dir), dC = delta(w, w4, r.kind, r.dir)
                const m = metaOf(r), pa = pill(a, r), pw = pill(w, r)
                const sparkKey = ({ util: 'util', carga: 'carga', productivo: 'productivo', ritmo: 'ritmo', phhs: 'precioHHStd', revhh: 'revHH', mpah: 'margenPAH', ing: 'ingreso' } as any)[r.key]
                const big = r.lvl === 0
                return (
                  <Fragment key={r.key}>
                    {r.group && <tr key={r.key + 'g'}><td colSpan={8} style={{ padding: '8px 10px 4px', fontSize: 10, fontWeight: 700, color: C.muted, letterSpacing: '.05em', background: '#FBFCFE', borderTop: '1px solid #F1F5F9' }}>{r.group}</td></tr>}
                    <tr key={r.key}>
                      <td title={r.tip} style={{ ...td, textAlign: 'left', position: 'sticky', left: 0, background: C.white, paddingLeft: r.lvl ? 26 : 10, fontWeight: big ? 700 : 500, color: big ? C.ink : C.slate, cursor: 'help' }}>{r.lvl ? '└ ' : ''}{r.label}{r.fx && <div style={{ fontSize: 10, fontWeight: 400, color: C.muted }}>{r.fx[0]} ÷ {r.fx[1]}</div>}</td>
                      <td style={{ ...td, fontWeight: 700, fontSize: big ? 15 : 13 }}>{pa ? <span style={{ background: pa.bg, color: pa.c, padding: '1px 8px', borderRadius: 99 }}>{fmtV(a, r.kind)}</span> : (tree ? fmtV(a, r.kind) : '…')}{tree && r.fx && <div style={{ fontSize: 10, fontWeight: 400, color: C.muted }}>{numTxt(tree.hoy, r)}</div>}</td>
                      <td style={{ ...td, color: dA.c, fontSize: 12 }}>{dA.t}</td>
                      <td style={{ ...td, fontWeight: 700, fontSize: big ? 15 : 13, borderLeft: '1px solid #E2E8F0' }}>{pw ? <span style={{ background: pw.bg, color: pw.c, padding: '1px 8px', borderRadius: 99 }}>{fmtV(w, r.kind)}</span> : (tree ? fmtV(w, r.kind) : '…')}{tree && r.fx && <div style={{ fontSize: 10, fontWeight: 400, color: C.muted }}>{numTxt(tree.sem, r)}</div>}</td>
                      <td style={{ ...td, color: dB.c, fontSize: 12 }}>{dB.t}</td>
                      <td style={{ ...td, color: dC.c, fontSize: 12 }}>{dC.t}</td>
                      <td style={{ ...td, borderLeft: '1px solid #E2E8F0', color: C.slate, fontSize: 12 }}>{m ? `${m.dir === 'down' ? '≤' : '≥'} ${fmtV(m.v, r.kind)}` : r.meta ? <span style={{ color: C.muted }} title="Falta definirla en Notion (METAS)">sin meta</span> : ''}</td>
                      <td style={{ ...td }}>{tree && sparkKey ? <Spark vals={tree.spark[sparkKey]} kind={r.kind} /> : ''}</td>
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '12px 16px', borderTop: '1px solid #F1F5F9' }}>
          <MixBar label="Mezcla de ingreso · hoy" m={mix(hoy)} /><MixBar label="Mezcla de ingreso · semana" m={mix(sem)} />
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <b style={{ fontSize: 14 }}>El día por squad</b>
          <span style={{ fontSize: 11, color: C.muted }}><span style={{ color: C.primary }}>●</span> limpiando · <span style={{ color: '#F59E0B' }}>●</span> traslado · <span style={{ color: C.red }}>|</span> ahora</span>
          <button onClick={() => go('cco_monitoring')} style={{ ...link, marginLeft: 'auto', fontSize: 12 }}>Abrir en Monitoring ›</button>
        </div>
        {!day && <p style={{ fontSize: 12, color: C.muted }}>…</p>}
        {day && !rows.length && <p style={{ fontSize: 12, color: C.muted }}>Aún no hay limpiezas iniciadas con cleaners asignados.</p>}
        {span && rows.map(r => (
          <div key={r.key} style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 2 }}><b>{r.label}</b><span style={{ color: C.muted }}>{fmtMin(r.cleanMs)} limpiando · {r.trips.length} traslado{r.trips.length === 1 ? '' : 's'}</span></div>
            <div style={{ position: 'relative', height: 20, borderRadius: 6, background: '#EEF2F7', overflow: 'hidden' }}>
              {r.segs.map((g, i) => <div key={i} title={`${g.kind === 'clean' ? g.label : 'Traslado'} · ${hm(g.s)}–${hm(g.e)}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(g.s - span.s) / (span.e - span.s) * 100}%`, width: `${Math.max(0.6, (g.e - g.s) / (span.e - span.s) * 100)}%`, background: g.kind === 'clean' ? C.primary : '#F59E0B', opacity: g.open ? .7 : 1 }} />)}
              <div style={{ position: 'absolute', top: 0, bottom: 0, width: 2, background: C.red, left: `${Math.min(100, Math.max(0, (now - span.s) / (span.e - span.s) * 100))}%` }} />
            </div>
          </div>
        ))}
        {span && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: C.muted }}><span>{hm(span.s)}</span><span>{hm(span.e)}</span></div>}
      </div>

      <p style={sec}>Atención — lo que necesita una decisión</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <div style={card}><p style={{ fontSize: 12, color: '#64748B' }}>Por cobrar (últimos 60 días)</p>
          <p style={{ fontSize: 26, fontWeight: 700, color: C.amber, letterSpacing: '-0.02em' }}>{owed ? money(owed.summary?.unpaidAmount || 0) : '…'}</p>
          <p style={{ fontSize: 11, color: C.muted }}>{owed ? `${owed.summary?.unpaidCount || 0} limpiezas sin facturar · ${money((owed.summary?.invoicedAmount || 0) + (owed.summary?.overdueAmount || 0))} facturado sin cobrar` : ''} <button onClick={() => go('earn_billing')} style={link}>ir a Billing →</button></p></div>
        <div style={card}><p style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>Alertas de hoy</p>
          {!day ? <p style={{ fontSize: 12, color: C.muted }}>…</p> : (late.length + noCleaners.length + (inc || 0) === 0) ? <p style={{ fontSize: 13, color: C.green, fontWeight: 600 }}>Todo en orden</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {late.slice(0, 3).map(c => <span key={c.id} style={{ fontSize: 11, fontWeight: 700, background: '#FEE2E2', color: '#991B1B', borderRadius: 99, padding: '2px 10px', alignSelf: 'flex-start' }}>{c.propertyText} · tarde</span>)}
              {late.length > 3 && <span style={{ fontSize: 11, color: C.muted }}>+{late.length - 3} más con retraso</span>}
              {noCleaners.length > 0 && <span style={{ fontSize: 11, fontWeight: 700, background: '#FEF3C7', color: '#92400E', borderRadius: 99, padding: '2px 10px', alignSelf: 'flex-start' }}>{noCleaners.length} sin cleaners asignados</span>}
              {!!inc && <span style={{ fontSize: 11, fontWeight: 700, background: '#FEF3C7', color: '#92400E', borderRadius: 99, padding: '2px 10px', alignSelf: 'flex-start' }}>{inc} incidente{inc > 1 ? 's' : ''} hoy</span>}
            </div>
          )}</div>
        <div style={card}><p style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>Rocks / Issues <span style={{ color: C.muted }}>(Notion)</span></p>
          {!notion ? <p style={{ fontSize: 12, color: C.muted }}>…</p> : notion.error ? <p style={{ fontSize: 12, color: C.amber }}>{notion.error}</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(notion.rocks || []).slice(0, 4).map((r: any) => (
                <div key={r.id} style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'baseline' }}>
                  <span style={{ flex: 1, color: C.ink }}>{r.title}</span>
                  {r.pct !== null && <b style={{ color: C.slate }}>{Math.round(r.pct <= 1 ? r.pct * 100 : r.pct)}%</b>}
                  <span style={{ fontSize: 10, fontWeight: 700, borderRadius: 99, padding: '1px 8px', background: r.state === 'Off Track' ? '#FEE2E2' : '#DBEAFE', color: r.state === 'Off Track' ? '#991B1B' : '#1D4ED8' }}>{r.state || '—'}</span>
                </div>
              ))}
              {(notion.rocks || []).length === 0 && <p style={{ fontSize: 12, color: C.muted }}>Sin Rocks activos</p>}
              <p style={{ fontSize: 12, color: C.slate, borderTop: '1px solid #F1F5F9', paddingTop: 6 }}><b>{(notion.issues || []).length}</b> issues abiertos</p>
              {(notion.issues || []).filter((i: any) => i.prioridad === 'Alta').slice(0, 3).map((i: any) => <span key={i.id} style={{ fontSize: 11, color: C.ink }}>• {i.name}</span>)}
            </div>
          )}</div>
      </div>
      <button onClick={() => go('scorecard')} style={{ ...link, alignSelf: 'flex-start' }}>Ver el Scorecard completo →</button>

      <button onClick={() => setShowDebug(v => !v)} style={{ ...link, alignSelf: 'flex-start', color: C.slate }}>{showDebug ? '▾' : '▸'} Debug</button>
      {showDebug && <pre style={{ background: C.ink, color: '#E2E8F0', padding: 12, borderRadius: 10, fontSize: 12, overflowX: 'auto' }}>{JSON.stringify({
        arbol: tree ? { ...tree.debug, disponible: tree.notas?.disponible, labor: tree.notas?.labor, periodos: { hoyHorasDeTurno: tree.hoy.sums.turno, diasPromJueves: tree.p4d.k, semanasProm: tree.p4w.k } } : { error: treeErr },
        metas: metas ? { fuente: metas.source, error: metas.error, filasNotion: metas.rows, valores: Object.fromEntries(Object.entries(metas.metas || {}).map(([k, v]: any) => [k, v.meta])) } : 'cargando',
        dia: { limpiezasHoy: cleanings.length, squads: rows.length, tardes: late.length, sinCleaners: noCleaners.length },
      }, null, 2)}</pre>}
    </div>
  )
}
