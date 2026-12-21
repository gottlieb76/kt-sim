export { Fraction } from './fraction.ts'
export { ProbabilityTree, certain, uniform, summarize } from './probability.ts'
export type { Branch, Distribution, Stage, TraceStep, Weighted } from './probability.ts'
export { classifyFaces, die, rerollWhen } from './dice.ts'
export { emptyExperiment, rollDice, classifyDice, selectReroll, rerollSelected, assignOutcome } from './experiment.ts'
export type {
  DiceSnapshot, ClassifiedSnapshot, SelectedSnapshot, ExperimentDie, DieOutcome,
  RollFact, Interpretation, RerollSelection, RerollChoice,
} from './experiment.ts'
export { defineExperiment } from './composition.ts'
export type { Experiment, StageResult } from './composition.ts'
export { emptyPool, rollPool, selectGroup, rerollGroup, classifyPool, poolKey } from './grouped.ts'
export type { GroupedPool, SelectedPool, ClassifiedPool, GroupSelection, PoolClassification } from './grouped.ts'
export { defaultLimits, type EvaluationLimits } from './limits.ts'
