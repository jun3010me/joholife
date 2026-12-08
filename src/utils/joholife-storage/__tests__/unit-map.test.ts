import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { SCENARIO_OF, UNIT_MAP, orderOf } from '../../../components/quiz/unit-map.ts';
import { SCENARIO_ID_RE } from '../progress.ts';

const root = process.cwd();
const readYaml = (p: string) => yaml.load(fs.readFileSync(path.join(root, 'public', p), 'utf-8')) as Record<string, unknown>;
const questionIds = new Set(((readYaml('questions/index.yaml').questionSets ?? []) as { id: string }[]).map((q) => q.id));
const programmingIds = new Set((readYaml('programming-exercises/index.yaml').exerciseSets ?? []) as string[]);

test('単元の地図：カテゴリIDと問題演習のIDは重ならない', () => {
  assert.equal(new Set(UNIT_MAP.map((c) => c.id)).size, UNIT_MAP.length);
  const all = UNIT_MAP.flatMap(orderOf);
  const dup = all.filter((id, i) => all.indexOf(id) !== i);
  assert.deepEqual(dup, []);
});

test('単元の地図：載せた問題演習は、どれも問題データがある', () => {
  for (const c of UNIT_MAP) {
    const known = c.isProgramming ? programmingIds : questionIds;
    for (const id of orderOf(c)) assert.ok(known.has(id), `${c.id} の ${id} が ${c.isProgramming ? 'programming-exercises' : 'questions'}/index.yaml にない`);
  }
});

test('単元の地図：シナリオとのつながりは、地図にある問題演習と正しいIDだけ', () => {
  const listed = new Set(UNIT_MAP.flatMap(orderOf));
  for (const [quizId, { tool, scenario }] of Object.entries(SCENARIO_OF)) {
    assert.ok(listed.has(quizId), quizId);
    assert.match(tool, SCENARIO_ID_RE);
    assert.match(scenario, SCENARIO_ID_RE);
  }
});
