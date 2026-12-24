import { Fraction } from './engine'
import type { inspectCheckpoints } from './application/pool-analysis'

export function PoolResults({ analysis, dice }: {
  analysis: ReturnType<typeof inspectCheckpoints>
  dice: number
}) {
  const { selected, summary, baseline, successes, joint } = analysis
  return (
    <div className="results">
      <section className="metrics" aria-live="polite">
        <div className="panel"><p>Expected successes</p><strong>{summary.successes.toNumber().toFixed(3)} <small>/ {dice}</small></strong>
          <span className="muted">{summary.successes.toString()} exact · started at {baseline.successes.toNumber().toFixed(3)}</span></div>
        <div className="panel"><p>At least one crit</p><strong>{summary.anyCrit.toPercentage()}</strong><span className="muted">{summary.anyCrit.toString()} exact</span></div>
      </section>
      <section className="panel"><h2>Success distribution</h2><p className="muted">{selected.name} · ordinary hits + crits</p>
        <div className="bars">{Array.from({ length: dice + 1 }, (_, count) => {
          const probability = successes.get(count) ?? new Fraction(0)
          return <div className="bar-row" key={count}><span>{count} {count === 1 ? 'success' : 'successes'}</span>
            <div className="track"><div style={{ width: probability.toPercentage(6) }} /></div>
            <b>{probability.toPercentage()}</b><small>{probability.toString()}</small></div>
        })}</div>
      </section>
      <section className="panel"><h2>Detailed outcomes</h2><p className="muted">Mutually exclusive outcomes after {selected.name.toLowerCase()}. Percentages are rounded; fractions are exact.</p>
        <details><summary>Show hits, crits, and misses ({joint.size} outcomes)</summary><div className="table-scroll"><table><thead><tr><th>Hits</th><th>Crits</th><th>Misses</th><th>Probability</th><th>Exact</th></tr></thead><tbody>
          {[...joint].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([key, probability]) => {
            const [hits, crits] = key.split(',').map(Number)
            return <tr key={key}><td>{hits}</td><td>{crits}</td><td>{dice - hits - crits}</td><td>{probability.toPercentage()}</td><td>{probability.toString()}</td></tr>
          })}
        </tbody></table></div></details>
      </section>
    </div>
  )
}
