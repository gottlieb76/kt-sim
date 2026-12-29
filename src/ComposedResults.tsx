import { useEffect, useId, useMemo, useState } from 'react'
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

export function ComposedResults({ config }: { config: PoolConfig }) {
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
  return <StageInspector stages={result.stages} dice={config.dice} />
}

type WorkbenchStage = Ready['stages'][number]

function readFraction(exact: string) {
  const [numerator, denominator = '1'] = exact.split('/')
  return new Fraction(BigInt(numerator), BigInt(denominator))
}

function summarizeStage(stage: WorkbenchStage, dice: number) {
  const first = stage.distribution[0].value
  if ('originals' in first) return `${dice} D6 · ${stage.distribution.length.toLocaleString()} face histograms`

  let total = new Fraction(0)
  for (const { value, exact } of stage.distribution) {
    if ('eligible' in value) {
      total = total.add(readFraction(exact).multiply(new Fraction(value.hits + value.crits)))
    } else if ('counts' in value && value.target !== null) {
      total = total.add(readFraction(exact))
    }
  }
  if ('eligible' in first) return `${total.toNumber().toFixed(3)} expected successes`
  return `${total.toPercentage()} chance to ${'face' in first ? 'roll a replacement' : 'select an eligible target'}`
}

function StageInspector({ stages, dice }: { stages: Ready['stages']; dice: number }) {
  const analysis = useMemo(() => {
    const checkpoints = [stages[1], stages[stages.length - 1]].map(stage => ({
      name: stage.name,
      distribution: stage.distribution.flatMap(({ value, exact }) =>
        'eligible' in value ? [{ value, probability: readFraction(exact) }] : []),
    }))
    return inspectCheckpoints(checkpoints, null)
  }, [stages])

  return <div className="results">
    <section className="panel">
      <h2>Final results</h2>
      <p className="muted">{analysis.selected.name}</p>
      <PoolResults analysis={analysis} dice={dice} />
    </section>
    <section className="panel">
      <h2>Chain analysis</h2>
      <p className="muted">Supports 1–12 D6 and up to one reroll per original die. Grouped results retain counts without individual die histories.</p>
      <ol className="stage-list">
        {stages.map(stage => <StageDetails key={stage.name} stage={stage} dice={dice} />)}
      </ol>
    </section>
  </div>
}

function StageDetails({ stage, dice }: { stage: WorkbenchStage; dice: number }) {
  const [expanded, setExpanded] = useState(false)
  const detailId = useId()
  const summary = useMemo(() => summarizeStage(stage, dice), [stage, dice])
  return <li>
    <div className="stage-overview">
      <button aria-expanded={expanded} aria-controls={detailId} onClick={() => setExpanded(!expanded)}>
        {stage.name}
      </button>
      <span>{summary}</span>
    </div>
    <div id={detailId} hidden={!expanded}>
      {expanded && <StageDistribution stage={stage} />}
    </div>
  </li>
}

function StageDistribution({ stage }: { stage: Ready['stages'][number] }) {
  const [page, setPage] = useState(0)
  const pageSize = 25
  const pages = Math.ceil(stage.distribution.length / pageSize)
  const value = stage.distribution[0].value
  return <section className="panel">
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
