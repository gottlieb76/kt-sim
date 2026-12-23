import { groupedExample, orderingExample } from '../src/experiment-examples.ts'
import { demo } from '../src/demo.ts'

console.log(demo())

const stages = groupedExample()
console.log('\n4. Extend an experiment — count successes with a developer-defined stage')
for (const stage of stages) console.log(stage.name, stage.distribution.length, 'states')
for (const { value, probability } of stages[4].distribution) {
  console.log(`${value} successes: ${probability} (${probability.toPercentage()})`)
}
const [assignmentFirst, classificationFirst] = orderingExample()
console.log('\n5. Reorder stages — chance of success with an assignment and reclassification')
console.log('Assignment first:', assignmentFirst.toString())
console.log('Reclassification first:', classificationFirst.toString())
