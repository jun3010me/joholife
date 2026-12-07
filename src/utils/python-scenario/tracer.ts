// Pythonシナリオレッスン：生徒のコードを1行ずつ実行し、各行のあとの変数の中身と出力を記録する（UI非依存）。
// ブラウザでは Pyodide で、テストでは python3 で同じソースを動かす。
// 記録するのはいちばん外側（モジュール）の変数だけ。関数の中の変数は、関数の単元を作るときに広げる。

export const TRACER_PY = String.raw`
import sys, json, builtins

_PS_LIMIT = 3000

class _PSStop(Exception):
    pass

class _PSOut:
    def __init__(self):
        self.parts = []
    def write(self, s):
        self.parts.append(str(s))
        return len(s)
    def flush(self):
        pass
    def text(self):
        return ''.join(self.parts)

def _ps_value(v):
    t = type(v).__name__
    if isinstance(v, bool) or v is None or isinstance(v, (int, float, str)):
        if isinstance(v, float) and (v != v or v in (float('inf'), float('-inf'))):
            return {'type': t, 'repr': repr(v), 'value': None}
        return {'type': t, 'repr': repr(v), 'value': v}
    if isinstance(v, (list, tuple)):
        items = [_ps_value(x) for x in list(v)[:50]]
        return {'type': t, 'repr': repr(v)[:300], 'value': None, 'items': items}
    if callable(v):
        return {'type': 'function', 'repr': getattr(v, '__name__', t), 'value': None}
    return {'type': t, 'repr': repr(v)[:300], 'value': None}

def _ps_snap(ns):
    out = {}
    for k, v in list(ns.items()):
        if k.startswith('_') or k in ('In', 'Out'):
            continue
        if type(v).__name__ == 'module':
            continue
        out[k] = _ps_value(v)
    return out

def _ps_run(code, inputs=None):
    out = _PSOut()
    ns = {'__name__': '__main__', '__builtins__': builtins}
    events = []
    count = [0]
    queue = list(inputs) if inputs is not None else None
    real_input = builtins.input

    inputs = []

    def fake_input(prompt=''):
        out.write(str(prompt))
        if queue is not None:
            v = queue.pop(0) if queue else ''
        else:
            v = real_input(str(prompt))
        # 入力した文字は出力に書き出さない（print の結果と2重に見えるため）。どこで入力したかだけ記録し、画面で区別して見せる
        inputs.append({'at': len(out.text()), 'text': str(v)})
        return v

    def local(frame, event, arg):
        if frame.f_code.co_filename == '<ps>' and frame.f_code.co_name == '<module>' and event == 'line':
            count[0] += 1
            if count[0] > _PS_LIMIT:
                raise _PSStop()
            events.append({'line': frame.f_lineno, 'vars': _ps_snap(frame.f_locals), 'out': len(out.text())})
        return local

    def glob(frame, event, arg):
        if frame.f_code.co_filename == '<ps>':
            return local
        return None

    error = None
    old_out, old_input = sys.stdout, builtins.input
    try:
        compiled = compile(code, '<ps>', 'exec')
    except SyntaxError as e:
        msg = str(e.msg)
        # Python 3.11（Pyodide）は全角の：を「: がない」と言うので、エラーの行に全角の記号があれば全角と伝える
        lines = code.split('\n')
        bad = lines[e.lineno - 1] if e.lineno and e.lineno <= len(lines) else ''
        if any(ch in bad for ch in '：（）＝　，＋－＊／＜＞［］＂'):
            msg = 'invalid character (全角)'
        return json.dumps({'ok': False, 'error': {'kind': type(e).__name__, 'message': msg, 'line': e.lineno}, 'output': '', 'vars': {}, 'steps': []}, ensure_ascii=False)
    sys.stdout = out
    builtins.input = fake_input
    sys.settrace(glob)
    try:
        exec(compiled, ns)
    except _PSStop:
        error = {'kind': 'TooLong', 'message': 'くり返しが多すぎるので止めました', 'line': events[-1]['line'] if events else None}
    except BaseException as e:
        line = None
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == '<ps>':
                line = tb.tb_lineno
            tb = tb.tb_next
        error = {'kind': type(e).__name__, 'message': str(e), 'line': line}
    finally:
        sys.settrace(None)
        sys.stdout = old_out
        builtins.input = old_input

    final = {'vars': _ps_snap(ns), 'out': len(out.text())}
    # 「その行を実行したあと」の状態に並べ替える（line イベントは行を実行する前に来るため）
    steps = []
    for i, ev in enumerate(events):
        after = events[i + 1] if i + 1 < len(events) else final
        steps.append({'line': ev['line'], 'vars': after['vars'], 'out': after['out']})
    if error is not None and steps:
        steps[-1]['vars'] = final['vars']
    return json.dumps({'ok': error is None, 'error': error, 'output': out.text(), 'vars': final['vars'], 'steps': steps, 'inputs': inputs}, ensure_ascii=False)
`;

export interface PyValue {
  type: string;
  repr: string;
  value: number | string | boolean | null;
  items?: PyValue[];
}

export interface TraceStep {
  /** 実行した行（1から） */
  line: number;
  /** その行を実行したあとの変数 */
  vars: Record<string, PyValue>;
  /** その行を実行したあとまでの出力の長さ */
  out: number;
}

export interface RunResult {
  ok: boolean;
  error: { kind: string; message: string; line: number | null } | null;
  output: string;
  vars: Record<string, PyValue>;
  steps: TraceStep[];
  /** input() で入力されたもの（at＝そのときの出力の長さ）。出力には含まない */
  inputs?: { at: number; text: string }[];
}

/** よくあるエラーを、高校生向けのひとことにする */
export function explainError(e: NonNullable<RunResult['error']>): string {
  const at = e.line ? `${e.line}行目：` : '';
  switch (e.kind) {
    case 'SyntaxError':
      if (/invalid (non-printable )?character/.test(e.message)) return `${at}全角の文字（：（ ）＝ や全角の空白など）がまざっています。半角に直そう。`;
      if (/expected ':'/.test(e.message)) return `${at}行の最後の :（コロン）を忘れていませんか。if・for・while・def の行の最後には : が必要です。`;
      return `${at}書き方がPythonのきまりに合っていません。かっこ（ ）や " " が閉じているか、全角の文字がまざっていないか確かめよう。`;
    case 'IndentationError':
      if (/expected an indented block/.test(e.message)) return `${at}: で終わる行の次の行は、字下げ（行の頭に空白4つ）が必要です。Tab キーを1回押してから打とう。`;
      if (/unexpected indent/.test(e.message)) return `${at}字下げしなくてよい行が字下げされています。Backspace で行の頭まで戻そう。`;
      if (/unindent does not match/.test(e.message)) return `${at}字下げの幅が、上の行とそろっていません。空白4つずつ（Tab 1回ずつ）にそろえよう。`;
      return `${at}行の頭の空白（字下げ）がずれています。`;
    case 'NameError': {
      const m = /name '(.+?)' is not defined/.exec(e.message);
      return `${at}${m ? `「${m[1]}」という名前の変数（や命令）はまだありません。` : 'まだない名前を使っています。'}つづりや、" " のつけ忘れを確かめよう。`;
    }
    case 'TypeError':
      return `${at}種類のちがうもの同士を計算しようとしています（たとえば 文字列 + 数値）。`;
    case 'ValueError':
      return `${at}数値に変換できない値です。int() に数字以外が入っていないか確かめよう。`;
    case 'ZeroDivisionError':
      return `${at}0で割ることはできません。`;
    case 'IndexError':
      return `${at}リストにない番号を使っています。番号は0から始まります。`;
    case 'TooLong':
      return `${at}くり返しが終わらないので止めました。くり返しが終わる条件を確かめよう。`;
    default:
      return `${at}エラーが出ました（${e.kind}: ${e.message}）`;
  }
}
