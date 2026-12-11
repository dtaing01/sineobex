// Runs a workflow script with stub agents, records each prompt, and checks none holds
// "undefined", "[object Object]" or an unfilled ${...}. node wf-render.mjs <script> [argsJSON]
import fs from 'node:fs'
const [, , file, a] = process.argv
const src = fs.readFileSync(file, 'utf8').replace(/^export const meta/m, 'const meta')
const prompts = []
const agent = async (p, o) => { prompts.push({ label: o && o.label, p }); return { missingPaths: [], openQuestions: [], head: 'x' } }
const pipeline = async (items, ...st) => { const out = []; for (const [i, it] of items.entries()) { let r = it; for (const s of st) { r = await s(r, it, i) } out.push(r) } return out }
const parallel = async (ts) => Promise.all(ts.map((t) => t()))
const AsyncFn = Object.getPrototypeOf(async function () {}).constructor
await new AsyncFn('agent', 'pipeline', 'parallel', 'phase', 'log', 'args', 'budget', src)(agent, pipeline, parallel, () => {}, () => {}, a ? JSON.parse(a) : undefined, { total: null })
let bad = 0
for (const { label, p } of prompts) {
  for (const re of [/undefined/, /\[object Object\]/, /\$\{/]) if (re.test(p)) { bad++; console.log(label, 'holds', re, p.slice(Math.max(0, p.search(re) - 80), p.search(re) + 40)) }
}
console.log(prompts.length, 'prompts:', prompts.map((x) => `${x.label} ${x.p.length}`).join(', '))
fs.writeFileSync(file + '.prompts.json', JSON.stringify(prompts, null, 1))
process.exit(bad ? 1 : 0)
