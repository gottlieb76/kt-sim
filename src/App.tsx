import { useState } from 'react'
import { ComposedResults } from './ComposedResults'
import type { PoolConfig, RerollPolicy } from './engine/pool'
import './App.css'

const initial: PoolConfig = { dice: 4, hitTarget: 3, critTarget: 6, rerolls: 1, policy: 'misses' }
const policies: Record<RerollPolicy, string> = {
  misses: 'Misses only', twos: 'Only faces showing 2', 'non-crits': 'Non-crits (misses first)',
}

function App() {
  const [config, setConfig] = useState<PoolConfig>(initial)
  const [stageIndex, setStageIndex] = useState<number | null>(null)
  const numberControl = (label: string, field: 'dice' | 'hitTarget' | 'critTarget' | 'rerolls', min: number, max: number) => (
    <label>{label}<select value={config[field]} onChange={event => {
      const value = Number(event.target.value)
      setConfig(previous => ({ ...previous, [field]: value, rerolls: field === 'dice' ? Math.min(previous.rerolls, value) : field === 'rerolls' ? value : previous.rerolls }))
    }}>
      {Array.from({ length: max - min + 1 }, (_, index) => index + min).map(value =>
        <option key={value} value={value}>{value}{field === 'hitTarget' || field === 'critTarget' ? '+' : ''}</option>)}
    </select></label>
  )

  return (
    <main>
      <header><p className="eyebrow">KT-SIM / PROBABILITY LAB</p><h1>Explore the odds.</h1>
        <p className="intro">Build a dice pool, apply a reroll, and see exactly what changes.</p></header>
      <div className="workspace">
        <aside className="panel controls">
          <h2>Your chain</h2><p className="muted">D6 rolls · exact probabilities</p>
          <section><h3><span className="step">01</span> Roll & classify</h3>
            {numberControl('Dice in the pool', 'dice', 1, 12)}
            <div className="pair">{numberControl('Hit on', 'hitTarget', 2, 6)}{numberControl('Crit on', 'critTarget', 2, 6)}</div>
            <p className="note">Crits take priority over hits. Successes include both ordinary hits and crits.</p>
            <div className="faces" aria-label="Face outcomes">{[1, 2, 3, 4, 5, 6].map(face => {
              const outcome = face >= config.critTarget ? 'crit' : face >= config.hitTarget ? 'hit' : 'miss'
              return <div key={face} className={`face ${outcome}`}><b>{face}</b><small>{outcome}</small></div>
            })}</div>
          </section>
          <section><h3><span className="step">02</span> Reroll</h3>
            {numberControl('Shared reroll budget', 'rerolls', 0, config.dice)}
            <label>Which dice?<select value={config.policy} onChange={event => setConfig({ ...config, policy: event.target.value as RerollPolicy })}>
              {Object.entries(policies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <p className="note">Up to {config.rerolls} original dice across the whole pool. Each die can be rerolled once; unused rerolls are skipped. Non-crits rerolls misses before hits.</p>
          </section>
          <button className="reset" onClick={() => { setConfig({ ...initial }); setStageIndex(null) }}>Reset example</button>
        </aside>
        <ComposedResults config={config} stageIndex={stageIndex} onSelect={setStageIndex} />
      </div>
      <footer>Probability sandbox · No saves, damage, or other Kill Team rules applied.</footer>
    </main>
  )
}

export default App
