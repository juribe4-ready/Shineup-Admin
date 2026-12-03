import { useEffect, useMemo, useState } from 'react'
import CommandDetail from './CommandDetail'
import { useIsMobile } from './reports/shared'

const C = { primary: '#6366F1', ink: '#0F172A', slate: '#475569', muted: '#94A3B8', border: '#E2E8F0', bg: '#F8FAFC', white: '#FFFFFF', green: '#047857', red: '#B91C1C', amber: '#B45309' }
const TONE = { r: C.red, a: C.amber, g: C.green } as const
const SEGC: Record<string, string> = { STR: '#4F46E5', Relleno: '#F59E0B' }
const OWN = { com: { bg: '#EDE9FE', c: '#6D28D9', t: 'Comercial' }, ops: { bg: '#DBEAFE', c: '#1D4ED8', t: 'Operación' }, tur: { bg: '#E2E8F0', c: '#334155', t: 'Turnos' }, dsp: { bg: '#FEF3C7', c: '#92400E', t: 'Despacho' } }
const jget = async (url: string) => { try { const r = await fetch(url); return r.ok ? await r.json() : null } catch { return null } }
const etToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const money = (n: number | null | undefined, d = 0) => n === null || n === undefined || !Number.isFinite(n) ? '—' : (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const h1 = (n: number | null | undefined) => n === null || n === undefined || !Number.isFinite(n) ? '—' : `${n.toFixed(1)} h`
const pc = (n: number | null | undefined) => n === null || n === undefined || !Number.isFinite(n) ? '—' : `${Math.round(n * 100)}%`
const sgn = (n: number) => (n >= 0 ? '+' : '−')

const Tag = ({ k }: { k: keyof typeof OWN }) => <span style={{ fontSize: 10, fontWeight: 800, borderRadius: 99, padding: '2px 8px', background: OWN[k].bg, color: OWN[k].c }}>{OWN[k].t}</span>
const Card = ({ children, pad = '12px 14px' }: { children: React.ReactNode; pad?: string }) => <div style={{ background: C.white, border: `1.5px solid ${C.border}`, borderRadius: 12, padding: pad }}>{children}</div>

// diferencia contra la referencia (pp para ratios, % para valores)
const dPP = (a: number | null, b: number | null, dir = 1) => { if (a === null || b === null) return null; const d = (a - b) * 100; return { t: `${sgn(d)}${Math.abs(Math.round(d))} pp`, c: Math.abs(d) < 1 ? C.muted : (d * dir > 0 ? C.green : C.red) } }
const dPct = (a: number | null, b: number | null, dir = 1) => { if (a === null || b === null || b === 0) return null; const d = (a - b) / Math.abs(b) * 100; return { t: `${sgn(d)}${Math.abs(Math.round(d))}%`, c: Math.abs(d) < 1 ? C.muted : (d * dir > 0 ? C.green : C.red) } }

type Act = { tone: 'r' | 'a' | 'g'; name: string; val: string; ref: string; text: string; impact?: string; how?: string; sort: number }

// Reglas de "Qué hacer": comparan el periodo contra su referencia (Hoy vs prom. 4 mismos días · Semana vs semana pasada) y las metas de Notion
function buildActs(p: any, R: any, refLabel: string, per: string, metas: any, segs: any): Act[] {
  const out: Act[] = []; const s = p.sums, r = p.r, rr = R.r
  const ns = r.revHH, precio = r.precioEst
  if (s.turno <= 0 && s.limp <= 0) return [{ tone: 'g', name: 'Sin datos', val: '—', ref: '', text: 'Aún no hay turnos ni limpiezas en este periodo.', sort: -1 }]
  // 1 · Rendimiento
  if (r.rend !== null && rr.rend !== null && ns !== null && precio !== null) {
    const gap = rr.rend - r.rend; const imp = gap * precio * s.limpDone
    const sr = segs.STR.rend, re = segs.Relleno.rend
    const worst = sr !== null && re !== null ? (re < sr - 0.1 ? `Los STR van en ${pc(sr)}; el que se cae es Relleno (${pc(re)}).` : sr < re - 0.1 ? `Los Relleno van en ${pc(re)}; el que se cae es STR (${pc(sr)}).` : `STR ${pc(sr)} · Relleno ${pc(re)}.`) : ''
    out.push({ tone: gap > 0.05 ? 'r' : gap > 0.02 ? 'a' : 'g', name: 'Rendimiento', val: pc(r.rend), ref: `${refLabel} ${pc(rr.rend)}`,
      text: gap > 0.02 ? `Tardan más que ${refLabel}. ${worst}` : `En línea con ${refLabel}. ${worst}`, impact: gap > 0.02 && imp > 20 ? `−${money(imp)} ${per}` : undefined,
      how: gap > 0.02 ? `si vuelve a ${pc(rr.rend)}: (${pc(rr.rend)} − ${pc(r.rend)}) × ${money(precio, 2)} × ${h1(s.limpDone)}` : undefined, sort: gap > 0.02 ? imp : -0.5 })
  }
  // 2 · Productivo
  if (r.productivo !== null && rr.productivo !== null && ns !== null) {
    const gap = rr.productivo - r.productivo; const imp = gap * s.turno * ns
    if (gap > 0.04) out.push({ tone: gap > 0.1 ? 'r' : 'a', name: 'Productivo', val: pc(r.productivo), ref: `${refLabel} ${pc(rr.productivo)}`, text: `${h1(s.turno - s.limp)} pagadas sin limpiar (traslado, espera o sin casa). Agenda más o ajusta el cierre.`, impact: `+${money(imp)} ${per}`, how: `(${pc(rr.productivo)} − ${pc(r.productivo)}) × ${h1(s.turno)} × ${money(ns, 2)}`, sort: imp })
  }
  // 3 · Utilización
  const utilMeta = metas?.metas?.utilizacion?.meta != null ? metas.metas.utilizacion.meta / 100 : null
  if (r.util !== null && rr.util !== null && r.productivo !== null && ns !== null) {
    const below = utilMeta !== null ? r.util < utilMeta - 0.02 : r.util < rr.util - 0.03
    const imp5 = 0.05 * s.disp * r.productivo * ns, lab5 = 0.05 * s.disp * (r.tarifa || 0)
    out.push({ tone: below ? ((utilMeta !== null ? utilMeta - r.util : rr.util - r.util) > 0.1 ? 'r' : 'a') : 'g', name: 'Utilización', val: pc(r.util), ref: utilMeta !== null ? `meta ${pc(utilMeta)}` : `${refLabel} ${pc(rr.util)}`,
      text: below ? `${h1(s.disp - s.turno)} disponibles sin turno. Si hay demanda, ofrece limpiezas urgentes o Relleno en esas horas.` : `Turnos en línea (${h1(s.disp - s.turno)} disponibles sin turno).`,
      impact: below ? `+${money(imp5)} ${per} por cada +5 pp` : undefined, how: below ? `5% × ${h1(s.disp)} × ${pc(r.productivo)} × ${money(ns, 2)} · menos labor ≈ ${money(lab5)} = ${money(imp5 - lab5)} de margen` : undefined, sort: below ? imp5 : -0.4 })
  }
  // 4 · Traslado STR→STR
  const tm = metas?.metas?.traslado_str?.meta ?? 10
  if (r.trasladoSS !== null) out.push({ tone: r.trasladoSS > tm * 1.5 ? 'r' : r.trasladoSS > tm ? 'a' : 'g', name: 'Traslado STR→STR', val: `${Math.round(r.trasladoSS)} min`, ref: `meta ≤ ${tm} min`, text: r.trasladoSS > tm ? `Entre casas STR seguidas pasa de la meta (${s.nGapSS} tramos).` : 'Entre casas STR seguidas, en meta.', sort: r.trasladoSS > tm ? 1 : -0.3 })
  return out.sort((a, b) => b.sort - a.sort).slice(0, 4)
}

const segStats = (p: any) => {
  const g = p.sums.s2; const tl = g.STR.limp + g.Relleno.limp, ti = g.STR.ing + g.Relleno.ing
  const f = (k: 'STR' | 'Relleno') => { const x = g[k]; const rend = x.limpStd > 0 ? x.std / x.limpStd : null; const rev = x.limpDone > 0 ? x.revDone / x.limpDone : null
    return { k, hPct: tl > 0 ? x.limp / tl : 0, iPct: ti > 0 ? x.ing / ti : 0, rend, rev, precio: rend && rev ? rev / rend : null, n: x.n } }
  return { STR: f('STR'), Relleno: f('Relleno'), tl, ti }
}

export default function CommandCenterPage({ onNavigate }: { onNavigate?: (p: any) => void }) {
  const mobile = useIsMobile()
  const real = etToday()
  const [asOf, setAsOf] = useState(real)
  const [tree, setTree] = useState<any>(null)
  const [treeErr, setTreeErr] = useState<string | null>(null)
  const [metas, setMetas] = useState<any>(null)
  const [detail, setDetail] = useState<{ seg: 'STR' | 'Relleno'; scope: 'hoy' | 'sem' } | null>(null)
  const [showDebug, setShowDebug] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 300000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let alive = true; setTreeErr(null)
    jget(`/api/getDashboard?action=commandTree${asOf !== real ? `&date=${asOf}` : ''}`).then(j => { if (!alive) return; if (j?.error) { setTreeErr(j.error); setTree(null) } else if (j) setTree(j); else { setTreeErr('sin respuesta del servidor'); setTree(null) } })
    return () => { alive = false }
  }, [asOf, tick])
  useEffect(() => { jget('/api/getDashboard?action=metas').then(setMetas) }, [])

  const live = tree ? tree.live : asOf === real
  const dayName = new Date(asOf + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' })
  const cols = useMemo(() => !tree ? null : ([
    { key: 'hoy' as const, title: live ? 'HOY' : dayName.toUpperCase(), sub: live ? `a las ${tree.nowET} · vs prom. de los últimos 4 ${dayName}s` : `día completo · vs prom. de los 4 ${dayName}s anteriores`, bg: '#4F46E5', p: tree.hoy, R: tree.p4d, refLabel: `prom. ${dayName}s`, per: live ? 'hoy' : 'ese día' },
    { key: 'sem' as const, title: 'SEMANA', sub: `lun a ${live ? `hoy ${tree.nowET}` : dayName} · vs semana pasada`, bg: '#0F172A', p: tree.sem, R: tree.semPas, refLabel: 'sem. pasada', per: '/ sem' },
  ]), [tree, live, dayName])
  const nsMeta = metas?.metas?.rev_hh?.meta ?? 50
  const gridCols = mobile ? '1fr' : '1fr 1fr'

  const Section = ({ n, title, sub, render }: { n: string; title: string; sub?: string; render: (c: NonNullable<typeof cols>[number]) => React.ReactNode }) => (
    <div style={{ marginTop: 16 }}>
      <div style={{ marginBottom: 6 }}><span style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '.05em', textTransform: 'uppercase' }}>{n} {title}</span> {sub && <span style={{ fontSize: 11, color: C.muted }}>{sub}</span>}</div>
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: 16, alignItems: 'stretch' }}>
        {(cols || [null, null]).map((c, i) => <div key={i} style={{ minWidth: 0 }}>{c ? (<>{mobile && <div style={{ fontSize: 10, fontWeight: 800, color: c.bg, marginBottom: 4 }}>{c.title}</div>}{render(c)}</>) : <div style={{ height: 120, borderRadius: 12, background: '#EEF2F7' }} />}</div>)}
      </div>
    </div>
  )

  const Mini = ({ label, val, delta, deltaTxt, tag, formula, dark, extra }: { label: string; val: string; delta?: { t: string; c: string } | null; deltaTxt?: string; tag?: React.ReactNode; formula: string; dark?: boolean; extra?: React.ReactNode }) => (
    <div style={{ flex: 1, minWidth: 0, background: dark ? '#1E293B' : '#fff', color: dark ? '#fff' : C.ink, border: `1.5px solid ${dark ? '#1E293B' : C.border}`, borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', opacity: .75 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15, marginTop: 2 }}>{val}</div>
      {delta && <div style={{ fontSize: 11, fontWeight: 700, color: dark ? (delta.c === C.green ? '#86EFAC' : delta.c === C.red ? '#FCA5A5' : '#CBD5E1') : delta.c }}>{delta.t} <span style={{ opacity: .7, fontWeight: 500 }}>{deltaTxt}</span></div>}
      {extra}
      <div style={{ fontSize: 10, opacity: .6, marginTop: 3 }}>{formula}</div>{tag && <div style={{ marginTop: 4 }}>{tag}</div>}
    </div>
  )
  const Op = ({ s }: { s: string }) => <div style={{ display: 'flex', alignItems: 'center', fontSize: 26, fontWeight: 800, color: C.muted, padding: '0 1px' }}>{s}</div>

  const renderNS = (c: NonNullable<typeof cols>[number]) => {
    const r = c.p.r, rr = c.R.r
    const above = r.revHH !== null && r.revHH >= nsMeta
    return <div style={{ display: 'flex', gap: 4, alignItems: 'stretch' }}>
      <Mini label="Precio por hora estándar" val={money(r.precioEst, 2)} delta={dPct(r.precioEst, rr.precioEst)} deltaTxt={`vs ${c.refLabel}`} tag={<Tag k="com" />} formula="North Star ÷ Rendimiento" />
      <Op s="×" />
      <Mini label="Rendimiento" val={pc(r.rend)} delta={dPP(r.rend, rr.rend)} deltaTxt={`vs ${c.refLabel}`} tag={<Tag k="ops" />} formula="estándar ÷ limpiando" />
      <Op s="=" />
      <Mini dark label="★ North Star" val={money(r.revHH, 2)} delta={dPct(r.revHH, rr.revHH)} deltaTxt={`vs ${c.refLabel}`} formula="ingreso ÷ horas limpiando" extra={r.revHH !== null ? <div style={{ fontSize: 10, color: '#FDE68A', marginTop: 2 }}>{above ? '▲ sobre' : '▼ bajo'} la meta ${nsMeta}</div> : null} />
    </div>
  }

  const renderMade = (c: NonNullable<typeof cols>[number]) => {
    const st = segStats(c.p); const R = st.Relleno, S = st.STR
    const bar = (title: string, a: number, b: number) => (
      <div style={{ marginBottom: 7 }}><div style={{ fontSize: 11, color: C.slate, marginBottom: 2 }}>{title}</div>
        <div style={{ display: 'flex', height: 24, borderRadius: 6, overflow: 'hidden', background: '#EEF2F7' }}>
          {[['STR', a], ['Relleno', b]].map(([k, v]) => <div key={k as string} style={{ width: `${(v as number) * 100}%`, background: SEGC[k as string], color: '#fff', fontSize: 10.5, fontWeight: 700, textAlign: 'center', padding: '4px 0', overflow: 'hidden', whiteSpace: 'nowrap' }}>{(v as number) >= 0.12 ? `${k} ${Math.round((v as number) * 100)}%` : ''}</div>)}
        </div></div>)
    const slow = R.rend !== null && S.rend !== null && R.rend < S.rend - 0.15
    const noteEl = st.tl <= 0 ? 'Aún no hay limpiezas iniciadas.' : slow
      ? <><b>Relleno es {Math.round(R.hPct * 100)}% de tus horas pero {Math.round(R.iPct * 100)}% del ingreso</b>, y es donde más se demoran ({pc(R.rend)}). STR va en {pc(S.rend)}.</>
      : <>STR {Math.round(S.hPct * 100)}% de las horas y {Math.round(S.iPct * 100)}% del ingreso · Relleno {Math.round(R.hPct * 100)}% y {Math.round(R.iPct * 100)}%.</>
    const row = (x: typeof S, bad: boolean) => (
      <tr key={x.k} onClick={() => setDetail({ seg: x.k as any, scope: c.key })} style={{ borderTop: '1px solid #F1F5F9', cursor: 'pointer', background: bad ? '#FEF2F2' : 'transparent' }}>
        <td style={{ padding: '8px 4px' }}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: SEGC[x.k], marginRight: 6 }} /><b>{x.k}</b></td>
        <td style={{ textAlign: 'right' }}>{Math.round(x.hPct * 100)}%</td><td style={{ textAlign: 'right' }}>{Math.round(x.iPct * 100)}%</td><td style={{ textAlign: 'right' }}>{money(x.precio, 2)}</td>
        <td style={{ textAlign: 'right', fontWeight: bad ? 800 : 700, color: bad ? C.red : C.ink }}>{pc(x.rend)}</td><td style={{ textAlign: 'right', fontWeight: bad ? 800 : 700, color: bad ? C.red : C.ink }}>{money(x.rev, 2)}</td><td style={{ textAlign: 'right', color: C.primary, fontWeight: 800, paddingLeft: 6 }}>›</td></tr>)
    return <Card>
      {bar('% de las horas limpiando', S.hPct, R.hPct)}{bar('% del ingreso', S.iPct, R.iPct)}
      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginTop: 6 }}><thead><tr style={{ color: C.muted, fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase' }}>{['', '% horas', '% ingreso', 'Precio/HH est.', 'Rendim.', 'Rev/HH', ''].map((h, i) => <td key={i} style={{ textAlign: i ? 'right' : 'left' }}>{h}</td>)}</tr></thead>
        <tbody>{row(S, false)}{row(R, slow)}</tbody></table>
      <div style={{ fontSize: 11.5, color: slow ? C.red : C.slate, marginTop: 7, lineHeight: 1.4 }}>{noteEl}</div>
      <div style={{ fontSize: 11, color: C.primary, fontWeight: 700, marginTop: 4 }}>Toca STR o Relleno para ver sus casas ›</div>
    </Card>
  }

  const renderActs = (c: NonNullable<typeof cols>[number]) => {
    const acts = buildActs(c.p, c.R, c.refLabel, c.per, metas, segStats(c.p))
    return <Card pad="0 12px">{acts.map((a, i) => (
      <div key={a.name} style={{ display: 'grid', gridTemplateColumns: '132px 1fr', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: i ? '1px solid #F1F5F9' : 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><div style={{ width: 8, alignSelf: 'stretch', minHeight: 42, borderRadius: 4, background: TONE[a.tone] }} />
          <div><div style={{ fontSize: 10, fontWeight: 800, color: C.slate, textTransform: 'uppercase', letterSpacing: '.04em' }}>{a.name}</div><div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1, color: TONE[a.tone] }}>{a.val}</div><div style={{ fontSize: 10, color: C.muted }}>{a.ref}</div></div></div>
        <div><div style={{ fontSize: 12, color: '#334155', lineHeight: 1.4 }}>{a.text}</div>{a.impact && <div style={{ marginTop: 2 }}><span style={{ fontSize: 16, fontWeight: 800, color: TONE[a.tone] }}>{a.impact}</span> <span style={{ fontSize: 10.5, color: C.slate }}>{a.how}</span></div>}</div>
      </div>))}</Card>
  }

  const Row = ({ name, sub, val, pct, color }: { name: string; sub: string; val: string; pct: number; color: string }) => (
    <div style={{ display: 'grid', gridTemplateColumns: '96px 1fr 78px', gap: 10, alignItems: 'center' }}>
      <div style={{ fontSize: 12, fontWeight: 700 }}>{name}<div style={{ fontSize: 10, fontWeight: 400, color: C.muted }}>{sub}</div></div>
      <div style={{ height: 22, borderRadius: 6, background: '#EEF2F7' }}><div style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%`, height: '100%', borderRadius: 6, background: color }} /></div>
      <div style={{ fontSize: 18, fontWeight: 800, textAlign: 'right' }}>{val}</div>
    </div>)
  const Chip = ({ txt, d, tag }: { txt: string; d: { t: string; c: string } | null; tag: React.ReactNode }) => (
    <div style={{ margin: '5px 0 5px 106px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, flexWrap: 'wrap' }}><span style={{ color: C.muted, fontSize: 16 }}>↓</span><b>{txt}</b>{d && <span style={{ color: d.c, fontWeight: 700, fontSize: 11 }}>{d.t}</span>}{tag}</div>)
  const renderHours = (c: NonNullable<typeof cols>[number]) => {
    const s = c.p.sums, r = c.p.r, rr = c.R.r
    return <Card>
      <Row name="Disponible" sub="desde que abrió el turno" val={h1(s.disp)} pct={1} color="#CBD5E1" />
      <Chip txt={`× Utilización ${pc(r.util)}`} d={dPP(r.util, rr.util)} tag={<Tag k="tur" />} />
      <Row name="De turno" sub="las horas que pagas" val={h1(s.turno)} pct={s.disp > 0 ? s.turno / s.disp : 0} color="#F59E0B" />
      <Chip txt={`× Productivo ${pc(r.productivo)}`} d={dPP(r.productivo, rr.productivo)} tag={<Tag k="dsp" />} />
      <Row name="Limpiando" sub="dentro de una casa" val={h1(s.limp)} pct={s.disp > 0 ? s.limp / s.disp : 0} color="#4F46E5" />
    </Card>
  }
  const Line = ({ lbl, val, sub, col, big, top }: { lbl: string; val: string; sub?: string; col?: string; big?: boolean; top?: boolean }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', borderTop: top ? `2px solid ${C.ink}` : '1px solid #F1F5F9', gap: 8 }}>
      <div style={{ fontSize: 13 }}><b>{lbl}</b> <span style={{ fontSize: 11, color: C.muted }}>{sub}</span></div><div style={{ fontSize: big ? 24 : 18, fontWeight: 800, color: col || C.ink, whiteSpace: 'nowrap' }}>{val}</div></div>)
  const renderMoney = (c: NonNullable<typeof cols>[number]) => {
    const s = c.p.sums, r = c.p.r; const open = s.limp - s.limpDone
    return <Card pad="6px 14px">
      <Line lbl="North Star × Horas en casas terminadas" val={money(s.ingreso)} sub={`${money(r.revHH, 2)} × ${h1(s.limpDone)}`} />
      <Line lbl="− Labor" val={money(s.labor)} sub={s.turno > 0 ? `${h1(s.turno)} × ${money(r.tarifa, 2)} tarifa prom.` : 'sin turnos registrados'} col={C.red} />
      <Line lbl="= Margen" val={s.turno > 0 ? money(r.margen) : '—'} col={C.green} big top />
      {open > 0.05 && <div style={{ fontSize: 10.5, color: C.muted, paddingBottom: 6 }}>Además hay {h1(open)} en casas aún abiertas: todavía no cuentan como ingreso.</div>}
    </Card>
  }

  const detailSummary = (c: NonNullable<typeof cols>[number], seg: 'STR' | 'Relleno') => { const x = segStats(c.p)[seg]; return [{ label: '% de las horas', v: `${Math.round(x.hPct * 100)}%` }, { label: '% del ingreso', v: `${Math.round(x.iPct * 100)}%` }, { label: 'Rendimiento', v: pc(x.rend), c: x.rend !== null && x.rend < 0.6 ? C.red : undefined }, { label: 'Revenue / HH', v: money(x.rev, 2) }, { label: 'Limpiezas', v: String(x.n) }] }
  const link: React.CSSProperties = { fontSize: 12, color: C.primary, cursor: 'pointer', background: 'none', border: 'none', padding: 0, fontWeight: 700 }
  const dc = cols && detail ? cols.find(c => c.key === detail.scope) : null

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <span style={{ fontSize: 12, color: C.slate }}>{live ? `Hoy ${new Date(asOf + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}${tree ? ` · datos a las ${tree.nowET} (hora de Columbus)` : ''}` : `Mirando ${new Date(asOf + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} (día completo)`}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="date" value={asOf} max={real} onChange={e => e.target.value && setAsOf(e.target.value)} style={{ border: `1px solid ${C.border}`, borderRadius: 8, height: 30, padding: '0 8px', fontSize: 12 }} />
          {!live && <button onClick={() => setAsOf(real)} style={link}>Volver a hoy</button>}
          <button onClick={() => setTick(t => t + 1)} style={link}>Actualizar</button>
        </span>
      </div>
      {treeErr && <div style={{ background: '#FEF2F2', color: C.red, borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 }}>No se pudo calcular: {treeErr}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: 16 }}>
        {(cols || [{ title: 'HOY', sub: 'cargando…', bg: '#4F46E5' }, { title: 'SEMANA', sub: 'cargando…', bg: '#0F172A' }]).map((c: any) => (
          <div key={c.title} style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '10px 16px', background: c.bg, borderRadius: 12, color: '#fff', flexWrap: 'wrap' }}><b style={{ fontSize: 17, letterSpacing: '.04em' }}>{c.title}</b><span style={{ fontSize: 11.5, opacity: .85 }}>{c.sub}</span></div>))}
      </div>
      <Section n="①" title="North Star: cuánto vale cada hora que limpias" sub="precio × rendimiento" render={renderNS} />
      <Section n="②" title="De qué está hecho" sub="STR y Relleno" render={renderMade} />
      <Section n="③" title="Qué hacer ahora" sub="ordenado por dinero en juego" render={renderActs} />
      <Section n="④" title="Cuántas horas limpias" sub="de las disponibles, cuántas pagas y cuántas son limpieza" render={renderHours} />
      <Section n="⑤" title="Se convierte en dinero" render={renderMoney} />
      <div style={{ display: 'flex', gap: 18, marginTop: 16, flexWrap: 'wrap' }}>
        <button onClick={() => onNavigate?.('cco_monitoring')} style={link}>Abrir el día por squad en Monitoring ›</button>
        <button onClick={() => onNavigate?.('scorecard')} style={link}>Scorecard completo →</button>
        <button onClick={() => onNavigate?.('earn_stats')} style={link}>Reports →</button>
        <button onClick={() => setShowDebug(v => !v)} style={{ ...link, color: C.slate, marginLeft: 'auto' }}>{showDebug ? '▾' : '▸'} Debug</button>
      </div>
      {showDebug && <pre style={{ background: C.ink, color: '#E2E8F0', padding: 12, borderRadius: 10, fontSize: 12, overflowX: 'auto', marginTop: 8 }}>{JSON.stringify({
        arbol: tree ? { ...tree.debug, live: tree.live, disponible: tree.notas?.disponible, labor: tree.notas?.labor, estandar: `cargado en ${tree.hoy.r.cobertura === null ? '—' : Math.round(tree.hoy.r.cobertura * 100) + '% (hoy)'} · ${tree.sem.r.cobertura === null ? '—' : Math.round(tree.sem.r.cobertura * 100) + '% (semana)'} de las casas terminadas; el precio por hora estándar estima el resto con el ritmo de las demás`, diasProm: { mismosDias: tree.p4d.k, semanas: tree.p4w.k } } : { error: treeErr },
        metas: metas ? { fuente: metas.source, error: metas.error, filasNotion: metas.rows, valores: Object.fromEntries(Object.entries(metas.metas || {}).map(([k, v]: any) => [k, v.meta])) } : 'cargando',
      }, null, 2)}</pre>}
      {detail && dc && <CommandDetail seg={detail.seg} scope={detail.scope} date={asOf} summary={detailSummary(dc, detail.seg)} mobile={mobile} onClose={() => setDetail(null)} />}
    </div>
  )
}
