import { useEffect, useMemo, useState } from 'react'
import { Fraction } from './engine'
import type { PoolConfig } from './engine/pool'
import { inspectCheckpoints } from './application/pool-analysis'
import type { WorkbenchResult } from './application/workbench-evaluation'
import { PoolResults } from './PoolResults'

type Ready = Extract<WorkbenchResult, { status: 'ready' }>
type Value = Ready['stages'][number]['distribution'][number]['value']

const targetLabels = { misses: 'miss', hits: 'hit', crits: 'crit' }

function describe(value: Value): string {
  if ('originals' in value) return value.originals.map((count, face) => `${face + 1}: ${count}`).join(', ')
  if ('counts' in value) {
    const target = value.target === null ? 'No eligible target' : `Target: ${targetLabels[value.target]}`
    const replacement = 'face' in value && value.face !== null ? ` · Replacement face: ${value.face}` : ''
    return `${describe(value.counts)} · ${target}${replacement}`
  }
  return `${value.misses} misses, ${value.hits} hits, ${value.crits} crits · ${value.eligible} eligible originals (${value.eligibleMisses} misses)`
}

export function ComposedResults({ config, stageIndex, onSelect }: {
  config: PoolConfig
  stageIndex: number | null
  onSelect: (index: number) => void
}) {
  const [completed, setCompleted] = useState<{ config: PoolConfig; result: WorkbenchResult }>()
  useEffect(() => {
    let worker: Worker | undefined
    let active = true
    function finish(result: WorkbenchResult) {
      if (!active) return
      active = false
      worker?.terminate()
      setCompleted({ config, result })
    }
    const fail = () => finish({ status: 'error', message: 'The calculation worker could not finish. Change a setting or reset to retry.' })
    try {
      worker = new Worker(new URL('./application/calculator.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<WorkbenchResult>) => finish(data)
      worker.onerror = fail
      worker.onmessageerror = fail
      worker.postMessage(config)
    } catch {
      fail()
    }
    return () => {
      if (active) worker?.terminate()
      active = false
    }
  }, [config])

  const result = completed?.config === config ? completed.result : undefined
  if (!result) return <section className="panel" role="status">Calculating exact results…</section>
  if (result.status === 'error') return <section className="panel" role="alert">
    <h2>Unable to calculate</h2><p>{result.message}</p>
  </section>
  return <StageInspector stages={result.stages} config={config} stageIndex={stageIndex} onSelect={onSelect} />
}

function StageInspector({ stages, config, stageIndex, onSelect }: {
  stages: Ready['stages']
  config: PoolConfig
  stageIndex: number | null
  onSelect: (index: number) => void
}) {
  const index = Math.min(stageIndex ?? stages.length - 1, stages.length - 1)
  const selected = stages[index]
  const analysis = useMemo(() => {
    const checkpoints = [stages[1], selected].flatMap(stage => {
      const distribution = stage.distribution.flatMap(({ value, exact }) => {
        if (!('eligible' in value)) return []
        const [numerator, denominator = '1'] = exact.split('/')
        return [{ value, probability: new Fraction(BigInt(numerator), BigInt(denominator)) }]
      })
      return distribution.length ? [{ name: stage.name, distribution }] : []
    })
    return checkpoints.length === 2 ? inspectCheckpoints(checkpoints, null) : null
  }, [stages, selected])

  return <div className="results">
    <section className="panel">
      <h2>Chain analysis</h2>
      <label>Inspect stage<select value={index} onChange={event => onSelect(Number(event.target.value))}>
        {stages.map(({ name }, position) => <option key={name} value={position}>{name}</option>)}
      </select></label>
      <p className="muted">Supports 1–12 D6 and up to one reroll per original die. Grouped results retain counts without individual die histories.</p>
    </section>
    <StageDistribution key={index} stage={selected} />
    {analysis && <PoolResults analysis={analysis} dice={config.dice} />}
  </div>
}

function StageDistribution({ stage }: { stage: Ready['stages'][number] }) {
  const [page, setPage] = useState(0)
  const pageSize = 25
  const pages = Math.ceil(stage.distribution.length / pageSize)
  const value = stage.distribution[0].value
  return <section className="panel">
    <h2>{stage.name}</h2>
    <p className="muted">{'originals' in value ? 'Face counts for interchangeable dice.'
      : 'counts' in value ? 'Counts before replacement is classified, with the selected target and any rolled face.'
        : 'Classified counts and eligibility of original dice.'}</p>
    <div className="table-scroll"><table><thead><tr><th>Retained state</th><th>Exact probability</th></tr></thead>
      <tbody>{stage.distribution.slice(page * pageSize, (page + 1) * pageSize).map(({ value, exact }, offset) =>
        <tr key={page * pageSize + offset}><td>{describe(value)}</td><td>{exact}</td></tr>)}</tbody>
    </table></div>
    {pages > 1 && <div className="stage-pages">
      <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous outcomes</button>
      <span role="status">Page {page + 1} of {pages}</span>
      <button disabled={page === pages - 1} onClick={() => setPage(page + 1)}>Next outcomes</button>
    </div>}
  </section>
}
