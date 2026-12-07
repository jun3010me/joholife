import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { TRACER_PY, type RunResult } from '../tracer.ts';
import { UNITS, UNIT_BY_ID } from '../scenarios.ts';
import { buildSaveData, validateSubmission } from '../submission.ts';

let hasPython = true;
try { execFileSync('python3', ['--version']); } catch { hasPython = false; }

function run(code: string, inputs: string[] = []): RunResult {
  const driver = `${TRACER_PY}\nimport sys, json\nreq = json.loads(sys.stdin.read())\nsys.__stdout__.write(_ps_run(req['code'], req['inputs']))\n`;
  const out = execFileSync('python3', ['-I', '-c', driver], { input: JSON.stringify({ code, inputs }), encoding: 'utf8' });
  return JSON.parse(out);
}

const answers = (unitId: string) => Object.fromEntries(UNIT_BY_ID[unitId].steps.map((s) => [s.id, s.answer]));
const allDone = (unitId: string) => UNIT_BY_ID[unitId].steps.map((s) => s.id);

test('全単元：模範解答で保存したファイルは合格する', { skip: !hasPython }, async () => {
  for (const u of UNITS) {
    const data = JSON.parse(JSON.stringify(buildSaveData(u, allDone(u.id), answers(u.id))));
    const r = await validateSubmission(data, u.id, run);
    assert.equal(r.valid, true, `${u.id}: ${r.message}`);
    assert.ok(r.code && r.code.includes(u.steps[u.steps.length - 1].answer.trim()), u.id);
  }
});

test('打っていない手順があると不合格', async () => {
  const u = UNIT_BY_ID.print;
  const typed = answers('print');
  delete typed[u.steps[1].id];
  const r = await validateSubmission(buildSaveData(u, allDone('print'), typed), 'print', run);
  assert.equal(r.valid, false);
  assert.match(r.message, /手順2/);
});

test('「完了」の印があっても、打った行がまちがっていれば不合格', { skip: !hasPython }, async () => {
  const u = UNIT_BY_ID.variables;
  const typed = answers('variables');
  const swap = u.steps[u.steps.length - 1];
  typed[swap.id] = swap.wrong?.[0] ?? 'a = b\nb = a';
  const r = await validateSubmission(buildSaveData(u, allDone('variables'), typed), 'variables', run);
  assert.equal(r.valid, false);
  assert.match(r.message, new RegExp(`手順${u.steps.length}`));
});

test('ほかの単元のファイル・ほかのシミュレータのファイルは不合格', async () => {
  const r1 = await validateSubmission(buildSaveData(UNIT_BY_ID.print, [], {}), 'if', run);
  assert.equal(r1.valid, false);
  assert.match(r1.message, /print/);
  const r2 = await validateSubmission({ simulator: 'data-analysis', steps: [] }, 'print', run);
  assert.equal(r2.valid, false);
});
