import React, { useState } from 'react'
import { C, Card, Seg } from './reports/shared'
import MarginTab from './reports/MarginTab'
import CompareTab from './reports/CompareTab'
import RankTab from './reports/RankTab'
import ProductividadTab from './reports/ProductividadTab'
import type { Nav } from './reports/HistoryView'

type Tab = 'margen' | 'productividad' | 'comparar' | 'casas' | 'clientes'
const TABS: [Tab, string][] = [['margen', 'Margen'], ['productividad', 'Productividad'], ['casas', 'Casas'], ['clientes', 'Clientes'], ['comparar', 'Comparar']]

class TabBoundary extends React.Component<{ children: any }, { err: string | null }> {
  state = { err: null as string | null }
  static getDerivedStateFromError(e: any) { return { err: String(e?.stack || e?.message || e).slice(0, 900) } }
  render() { return this.state.err ? <Card><b style={{ color: C.red }}>Esta pestaña tuvo un error</b><pre style={{ fontSize: 11, whiteSpace: 'pre-wrap', color: C.slate, marginTop: 6 }}>{this.state.err}</pre></Card> : this.props.children }
}

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>('margen')
  const [dbg, setDbg] = useState<any>(null)
  const [showDbg, setShowDbg] = useState(false)
  const [nav, setNav] = useState<Nav | null>(null)
  const goTab = (t: Tab) => { setNav(null); setTab(t) }
  return <div style={{ maxWidth: 1200, margin: '0 auto' }}>
    <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
      <Seg items={TABS} value={tab} onChange={v => goTab(v as Tab)} />
      <button onClick={() => setShowDbg(s => !s)} style={{ marginLeft: 'auto', border: 'none', background: 'none', color: C.muted, fontSize: 12, cursor: 'pointer' }}>{showDbg ? 'Ocultar' : 'Ver'} detalles técnicos</button>
    </div>
    {showDbg && <Card style={{ marginBottom: 12, background: '#0F172A', border: 'none' }}><pre style={{ margin: 0, color: '#A7F3D0', fontSize: 11.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{dbg ? JSON.stringify(dbg, null, 2) : 'Aún no hay consultas.'}</pre></Card>}
    <TabBoundary key={tab}>
    {tab === 'margen' && <MarginTab onDebug={setDbg} onGoDay={a => { setNav(a); setTab('casas') }} />}
    {tab === 'productividad' && <ProductividadTab onDebug={setDbg} />}
    {tab === 'comparar' && <CompareTab onDebug={setDbg} />}
    {tab === 'casas' && <RankTab key="p" entity="property" onDebug={setDbg} nav={nav} clearNav={() => { setNav(null); setTab('margen') }} />}
    {tab === 'clientes' && <RankTab key="c" entity="client" onDebug={setDbg} />}
    </TabBoundary>
  </div>
}
