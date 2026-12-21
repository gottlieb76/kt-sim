import type { Stage } from './probability.ts'

/** Only built-ins can promise a known number of distinct, positive successors. */
export type Facts = Readonly<{
  kind: 'history' | 'grouped'
  revision?: number
  selected?: boolean
  classified?: boolean
  dice?: number
  dieIds?: readonly string[]
  freshDice?: number
  originals?: readonly number[]
  choice?: Readonly<{ face: number; count: number }>
  replacementDice?: number
  minStates?: number
  alternatives?: number
}>

const metadata = Symbol('stage planning')
type Planning<I> = {
  name?: string
  preflight: (prior: Facts | undefined, initial?: unknown) => Facts
  alternatives?: (input: I) => number
}

export function planned<I, O>(
  operation: Stage<I, O>, preflight: Planning<I>['preflight'], alternatives?: Planning<I>['alternatives'],
  name?: string,
): Stage<I, O> {
  return Object.defineProperty(operation, metadata, { value: Object.freeze({ name, preflight, alternatives }) })
}

export function planning<I, O>(operation: Stage<I, O>): Planning<I> | undefined {
  return (operation as Stage<I, O> & { [metadata]?: Planning<I> })[metadata]
}

export function advanceRevision(revision: number | undefined, increment = 1) {
  if (revision === Number.MAX_SAFE_INTEGER) {
    throw new Error('Snapshot revision has no room for a successor. Start from an earlier revision.')
  }
  return revision === undefined ? undefined : revision + increment
}
