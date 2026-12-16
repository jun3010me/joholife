// ネットワーク構築シミュレータのシナリオ①②を、保存データの形で1手ずつ進めて確かめる。
// 素のJS（public/network-simulator/scripts/scenario/net-scenarios.js）を、window をまねた入れ物で読み込んで動かす。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { NET_FREE_KEY, readNetFree, writeNetFree } from '../progress.ts';
import { SCENARIO_ID_RE } from '../../joholife-storage/progress.ts';
import { judgeNetFile, judgeNetRecord } from '../submission.ts';
import { NETWORK_SCENARIO_TASKS } from '../../../components/quiz/network-scenario-tasks.ts';
import { quizIdOf } from '../../../components/quiz/unit-map.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';

interface Device { id: string; type: string; name: string; config: { ipAddress: string; subnetMask: string } }
interface Net { devices: Device[]; connections: { from: { deviceId: string }; to: { deviceId: string } }[] }
interface Ping { ok: boolean; from: Device; to: Device }
interface Step { text: string; hint: string; check?: unknown; ping?: unknown }
interface Scenario { id: string; json?: string; quiz: { href: string; text: string }; steps: Step[] }
interface Judge { advance(sc: Scenario, st: { steps: boolean[] }, net: Net, ping: Ping | null): { cleared: number[]; retry: string | null } }

const root = new URL('../../../../', import.meta.url);
const window = {} as { NET_SCENARIOS: Scenario[]; NetScenarioJudge: Judge };
runInNewContext(readFileSync(new URL('public/network-simulator/scripts/scenario/net-scenarios.js', root), 'utf8'), { window });

const dev = (name: string, type: string, ipAddress = '', subnetMask = '255.255.255.0'): Device => ({ id: name, type, name, config: { ipAddress, subnetMask } });
const cable = (a: string, b: string) => ({ from: { deviceId: a }, to: { deviceId: b } });

function play(id: string, net: Net) {
  const sc = window.NET_SCENARIOS.find((s) => s.id === id)!;
  const st = { steps: sc.steps.map(() => false) };
  const d = (name: string) => net.devices.find((x) => x.name === name)!;
  return {
    net, d,
    look: () => { window.NetScenarioJudge.advance(sc, st, net, null); return st.steps.filter(Boolean).length; },
    ping: (a: string, b: string, ok: boolean) => {
      const r = window.NetScenarioJudge.advance(sc, st, net, { ok, from: d(a), to: d(b) });
      return { done: st.steps.filter(Boolean).length, retry: r.retry };
    },
  };
}

test('シナリオの定義：IDの形・手順・リンク先・読み込むファイル', () => {
  const ids = window.NET_SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of window.NET_SCENARIOS) {
    assert.match(s.id, SCENARIO_ID_RE);
    assert.ok(s.quiz.text.includes('{link}'));
    assert.ok(existsSync(new URL(`src/pages${s.quiz.href}.astro`, root)), s.quiz.href);
    if (s.json) assert.ok(existsSync(new URL(`public${s.json}`, root)), s.json);
    for (const step of s.steps) {
      assert.ok(step.text && step.hint);
      assert.equal(Number(!!step.check) + Number(!!step.ping), 1, step.text);
    }
  }
});

test('①：直結からスイッチまで、順番どおりに進む', () => {
  const g = play('pc-lan', { devices: [], connections: [] });
  assert.equal(g.look(), 0);
  g.net.devices.push(dev('PC-1', 'pc', '192.168.1.100'), dev('PC-2', 'pc', '192.168.2.100'));
  assert.equal(g.look(), 1);
  g.net.connections.push(cable('PC-1', 'PC-2'));
  assert.equal(g.look(), 2);
  g.d('PC-1').config.ipAddress = '192.168.0.2';
  assert.equal(g.look(), 3);
  g.d('PC-2').config = { ipAddress: '192.168.0.3', subnetMask: '255.255.0.0' };
  assert.equal(g.look(), 3, 'サブネットマスクがちがう');
  g.d('PC-2').config.subnetMask = '255.255.255.0';
  assert.equal(g.look(), 4);

  const ng = g.ping('PC-1', 'PC-2', false);
  assert.equal(ng.done, 4);
  assert.ok(ng.retry);
  assert.equal(g.ping('PC-2', 'PC-1', true).done, 5, 'どちら向きのPingでもよい');

  g.net.devices.push(dev('スイッチ-1', 'switch'));
  assert.equal(g.look(), 5, '直結のケーブルが残っている');
  g.net.connections = [];
  assert.equal(g.look(), 6, '前の手順（直結）は戻らない');
  g.net.connections.push(cable('PC-1', 'スイッチ-1'), cable('スイッチ-1', 'PC-2'));
  assert.equal(g.look(), 7);
  g.net.devices.push(dev('PC-3', 'pc', '192.168.0.4'));
  assert.equal(g.look(), 7, '3台目がつながっていない');
  g.net.connections.push(cable('PC-3', 'スイッチ-1'));
  assert.equal(g.look(), 8);
  assert.equal(g.ping('PC-1', 'PC-2', true).done, 8, '3台目のPCが入っていないPing');
  assert.equal(g.ping('PC-3', 'PC-1', true).done, 9);
});

test('②：通る→失敗→直す→通る。直す前に進んだり、別の機器のPingで進んだりしない', () => {
  const sc = window.NET_SCENARIOS.find((s) => s.id === 'trouble')!;
  const g = play('trouble', JSON.parse(readFileSync(new URL(`public${sc.json}`, root), 'utf8')) as Net);
  assert.equal(g.look(), 0);
  assert.equal(g.ping('PC-1', 'PC-3', false).done, 0);
  assert.equal(g.ping('PC-1', 'PC-2', true).done, 1);
  assert.equal(g.ping('PC-1', 'PC-3', false).done, 2);
  for (const [addr, ok] of [['192.168.3.5', false], ['192.168.1.0', false], ['192.168.1.255', false], ['192.168.1.101', false], ['192.168.1.102', true]] as const) {
    g.d('PC-3').config.ipAddress = addr;
    assert.equal(g.look(), ok ? 3 : 2, addr);
  }
  assert.ok(g.ping('PC-1', 'PC-3', false).retry);
  assert.equal(g.ping('PC-1', 'PC-3', true).done, 4);
});

test('1回のPingで、Pingの手順が2つ進むことはない', () => {
  const step = (text: string) => ({ text, hint: '', ping: () => true });
  const st = { steps: [false, false] };
  window.NetScenarioJudge.advance({ id: 'x', quiz: { href: '', text: '' }, steps: [step('a'), step('b')] }, st, { devices: [], connections: [] }, { ok: true, from: dev('a', 'pc'), to: dev('b', 'pc') });
  assert.deepEqual(st.steps, [true, false]);
});

test('フリー状態の保存：書いて読める。壊れていれば null', () => {
  const m = new Map<string, string>();
  const store = { get length() { return m.size; }, key: () => null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as StorageLike;
  assert.equal(NET_FREE_KEY, 'joholife:network-simulator:v1:free');
  assert.equal(readNetFree(store), null);
  writeNetFree(store, { devices: [], connections: [] }, new Date('2026-12-16T03:00:00Z'));
  assert.deepEqual(readNetFree(store), { devices: [], connections: [] });
  assert.equal(JSON.parse(m.get(NET_FREE_KEY)!).savedAt, '2026-12-16T03:00:00.000Z');
  m.set(NET_FREE_KEY, '{oops');
  assert.equal(readNetFree(store), null);
});

test('問題演習：シナリオごとに1つあり、手順の数・リンクが合っている', () => {
  assert.equal(NETWORK_SCENARIO_TASKS.length, window.NET_SCENARIOS.length);
  for (const sc of window.NET_SCENARIOS) {
    const t = NETWORK_SCENARIO_TASKS.find((x) => x.scenario === sc.id)!;
    assert.equal(t.steps, sc.steps.length);
    assert.equal(sc.quiz.href, `/quiz/${t.id}`);
    assert.equal(quizIdOf('network-simulator', sc.id), t.id);
    assert.ok(t.body.includes(`/network-simulator?scenario=${sc.id}&from=quiz`));
  }
});

test('提出の判定：全手順クリアだけが合格', () => {
  const task = NETWORK_SCENARIO_TASKS[1];
  const save = (done: boolean[], extra = {}) => ({ devices: [], connections: [], scenario: { id: 'trouble', completed: done.every(Boolean), steps: done.map((d, i) => ({ text: `手順の名前${i + 1}`, done: d })), ...extra } });
  assert.equal(judgeNetFile(task, save([true, true, true, true])).valid, true);
  assert.match(judgeNetFile(task, save([true, true, false, false])).message, /手順3「手順の名前3」がまだ.*2\/4/);
  assert.equal(judgeNetFile(task, save([true, true, true, true], { completed: false })).valid, false);
  assert.equal(judgeNetFile(task, save([true, true, true])).valid, false);
  assert.match(judgeNetFile(task, save([true, true, true, true], { id: 'pc-lan' })).message, /保存したものではありません/);
  for (const x of [null, {}, [], { devices: [], connections: [] }]) assert.equal(judgeNetFile(task, x).valid, false);

  assert.equal(judgeNetRecord(task, null).valid, false);
  assert.match(judgeNetRecord(task, { status: 'doing', state: save([true, false, false, false]) }).message, /手順2/);
  assert.equal(judgeNetRecord(task, { status: 'done', state: save([false, false, false, false]) }).valid, true);
});
