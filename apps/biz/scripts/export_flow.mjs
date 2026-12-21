import { writeFileSync, mkdirSync } from 'node:fs'
import { tables, csv, sensitivity } from '../src/flow/tables.ts'
const dir = process.argv[2] || 'fixtures/flow'
mkdirSync(dir, { recursive: true })
for (const [key, table] of Object.entries({ ...tables(), 조건비교: sensitivity() })) {
  writeFileSync(dir + '/' + key + '.csv', csv(table))
  console.log(key, table.length - 1)
}
