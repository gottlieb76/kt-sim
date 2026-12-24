import { evaluateWorkbench } from './workbench-evaluation'
import type { PoolConfig } from '../engine/pool'

self.onmessage = ({ data }: MessageEvent<PoolConfig>) => {
  self.postMessage(evaluateWorkbench(data))
}
