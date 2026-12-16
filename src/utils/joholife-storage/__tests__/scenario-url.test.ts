import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScenarioParams, scenarioHref, withScenario } from '../scenario-url.ts';
import { quizIdOf, scenarioLinkOf, SCENARIO_OF, TOOL_PATH } from '../../../components/quiz/unit-map.ts';

test('URL：何もつけなければフリー、?scenario= でシナリオ、&from=quiz で問題演習から', () => {
  assert.deepEqual(readScenarioParams(''), { scenario: null, fromQuiz: false });
  assert.deepEqual(readScenarioParams('?scenario=dh'), { scenario: 'dh', fromQuiz: false });
  assert.deepEqual(readScenarioParams('?scenario=dh&from=quiz'), { scenario: 'dh', fromQuiz: true });
  // 使えない文字のIDは読まない
  assert.equal(readScenarioParams('?scenario=<b>').scenario, null);
  // 今までの ?unit=（Python）・?mode=free（DB）も読み替える
  assert.equal(readScenarioParams('?unit=print', 'unit').scenario, 'print');
  assert.equal(readScenarioParams('?scenario=if&unit=print', 'unit').scenario, 'if');
  assert.equal(readScenarioParams('?scenario=library&mode=free').scenario, null);
});

test('URL：リンクを作る・いまのシナリオを書き換える', () => {
  assert.equal(scenarioHref('/data-analysis', 'box-basics'), '/data-analysis?scenario=box-basics&from=quiz');
  assert.equal(scenarioHref('/data-analysis', 'box-basics', false), '/data-analysis?scenario=box-basics');
  assert.equal(withScenario('https://x.jp/python-scenario?unit=print', 'if', 'unit'), 'https://x.jp/python-scenario?scenario=if');
  assert.equal(withScenario('https://x.jp/k?scenario=dh&from=quiz', 'sig'), 'https://x.jp/k?scenario=sig&from=quiz');
  assert.equal(withScenario('https://x.jp/k?scenario=dh&from=quiz', null), 'https://x.jp/k');
});

test('単元の地図：問題演習 ⇔ シナリオを行き来できる', () => {
  for (const [quizId, s] of Object.entries(SCENARIO_OF)) {
    if (s.tool === 'quiz') {
      // 語句スライドは、シミュレータではなく確認問題の合格とつながっている
      assert.equal(scenarioLinkOf(quizId), null);
      continue;
    }
    assert.ok(TOOL_PATH[s.tool], `${s.tool} のページ`);
    assert.equal(quizIdOf(s.tool, s.scenario), quizId, '同じシナリオを2つの問題演習につながない');
    assert.equal(scenarioLinkOf(quizId), `${TOOL_PATH[s.tool]}?scenario=${s.scenario}&from=quiz`);
  }
  assert.equal(quizIdOf('key-exchange', 'sym'), null);
  assert.equal(scenarioLinkOf('copyright'), null);
});
