import { useEffect, useState } from 'react'
import { PhotoPanel } from './reports/HistoryView'

const C = { ink: '#0F172A', slate: '#475569', muted: '#94A3B8', border: '#E2E8F0', primary: '#6366F1', green: '#047857', red: '#B91C1C', amber: '#B45309' }
const dow = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-ES', { weekday: 'short', timeZone: 'UTC' }).replace('.', '')
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US')

// Casas de un tipo (STR / Relleno) en el periodo, de la más lenta a la más rápida. Tocar una casa abre sus fotos.
export default function CommandDetail({ seg, scope, date, summary, mobile, onClose }: { seg: 'STR' | 'Relleno'; scope: 'hoy' | 'sem'; date: string; summary: { label: string; v: string; c?: string }[]; mobile: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<any[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [photo, setPhoto] = useState<any>(null)
  useEffect(() => {
    setRows(null); setErr(null)
    fetch(`/api/getDashboard?action=commandDetail&seg=${seg}&scope=${scope}&date=${date}`).then(r => r.json()).then(j => { if (j.error) setErr(j.error); else setRows(j.rows || []) }).catch(e => setErr(String(e.message || e)))
  }, [seg, scope, date])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !photo) onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [photo])
  const box: React.CSSProperties = mobile ? { position: 'fixed', left: 0, right: 0, bottom: 0, maxHeight: '88vh', borderRadius: '16px 16px 0 0' } : { position: 'fixed', top: 0, right: 0, bottom: 0, width: 640, maxWidth: '100vw' }
  const rc = (r: number | null) => r === null ? C.muted : r < 0.5 ? C.red : r < 0.75 ? C.amber : C.green
  return <>
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.35)', zIndex: 50 }} />
    <div style={{ ...box, zIndex: 51, background: '#fff', boxShadow: '0 0 30px rgba(15,23,42,.25)', overflowY: 'auto', padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 18 }}>{seg} · {scope === 'hoy' ? 'Hoy' : 'Semana'}</b>
        <span style={{ fontSize: 12, color: C.muted }}>de las más lentas a las más rápidas</span>
        <button onClick={onClose} style={{ marginLeft: 'auto', border: `1px solid ${C.border}`, background: '#fff', borderRadius: 8, height: 30, padding: '0 10px', cursor: 'pointer' }}>Cerrar ✕</button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>{summary.map(s => <div key={s.label} style={{ flex: '1 1 90px', border: `1px solid ${C.border}`, borderRadius: 10, padding: '6px 10px' }}><div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase' }}>{s.label}</div><div style={{ fontSize: 18, fontWeight: 800, color: s.c || C.ink }}>{s.v}</div></div>)}</div>
      {err && <div style={{ fontSize: 12, color: C.red }}>No se pudo cargar: {err}</div>}
      {!err && rows === null && <div style={{ fontSize: 12, color: C.muted }}>Cargando…</div>}
      {rows && rows.length === 0 && <div style={{ fontSize: 13, color: C.muted }}>No hay casas de este tipo en el periodo.</div>}
      {rows && rows.length > 0 && <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 520 }}>
        <thead><tr style={{ color: C.muted, fontSize: 10, textTransform: 'uppercase' }}>{['Casa', 'Estándar', 'Real', 'Rendimiento', 'Ingreso', '$/HH', ''].map((h, i) => <th key={i} style={{ textAlign: i === 0 ? 'left' : 'right', padding: '6px 4px', fontWeight: 700 }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.id} onClick={() => setPhoto({ id: r.id, property: r.property, date: r.date, squad: r.squad, type: r.type, dur: r.real / (r.n || 1), price: r.price, margen: null, cost: 0, photos: r.photos })} style={{ borderTop: '1px solid #F1F5F9', cursor: 'pointer' }}>
          <td style={{ padding: '7px 4px' }}><b>{r.property}</b><div style={{ fontSize: 10.5, color: C.muted }}>{[r.type, `${dow(r.date)} ${Number(r.date.slice(8))}`, r.squad].filter(Boolean).join(' · ')}{r.done ? '' : ' · en curso'}</div></td>
          <td style={{ textAlign: 'right' }}>{r.std !== null ? `${r.std.toFixed(1)} h` : '—'}</td><td style={{ textAlign: 'right' }}>{r.real.toFixed(1)} h</td>
          <td style={{ textAlign: 'right', fontWeight: 800, color: rc(r.rend) }}>{r.rend === null ? '—' : `${Math.round(r.rend * 100)}%`}</td>
          <td style={{ textAlign: 'right' }}>{r.done ? money(r.price) : '—'}</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{r.hh === null ? '—' : `$${r.hh.toFixed(0)}`}</td>
          <td style={{ textAlign: 'right', color: C.primary, fontWeight: 700 }}>{r.photos.length ? `📷 ${r.photos.length} ›` : '›'}</td></tr>)}</tbody></table></div>}
      <div style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>Rendimiento = horas estándar ÷ horas reales (100% = a tiempo). Casas sin estándar cargado no tienen rendimiento. Toca una casa para ver sus fotos.</div>
    </div>
    {photo && <PhotoPanel v={photo} mobile={mobile} onClose={() => setPhoto(null)} />}
  </>
}
