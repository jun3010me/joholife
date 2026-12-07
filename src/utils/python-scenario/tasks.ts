// Pythonシナリオレッスンの修了証課題（問題演習）。1つの単元が1つの課題。
// 単元を足したら、pages/quiz/python-lesson-<番号>.astro を作り、
// public/questions/index.yaml と pages/quiz/index.astro の categoryConfig（python-lesson）にも追加する。
import { UNITS, type Unit } from './scenarios.ts';

export interface PythonLessonTask {
  /** 問題演習の単元ID（URLは /quiz/<id>） */
  id: string;
  unit: Unit;
  /** ①②… */
  mark: string;
  title: string;
}

const MARKS = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫';

export const PYTHON_LESSON_TASKS: PythonLessonTask[] = UNITS.map((u, i) => ({
  id: `python-lesson-${i + 1}`,
  unit: u,
  mark: MARKS[i] ?? String(i + 1),
  title: `Pythonレッスン${MARKS[i] ?? i + 1}${u.title}`,
}));

export const pythonLessonTask = (id: string) => PYTHON_LESSON_TASKS.find((t) => t.id === id);

/** 単元の提出ページ */
export const submitPathFor = (unitId: string) => {
  const t = PYTHON_LESSON_TASKS.find((x) => x.unit.id === unitId);
  return t ? `/quiz/${t.id}` : '/quiz';
};
