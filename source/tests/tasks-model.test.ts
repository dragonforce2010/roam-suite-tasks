import test from 'node:test';
import assert from 'node:assert/strict';
import type { GraphBlock, RoamClient } from '../packages/core/src/types.ts';
import { activityDays, addDays, completeTask, completeTaskText, completionTimestamp, dateKey, extractTags, filterTasks, parseDate, readTasks, scheduleTask, upsertAttribute, weekStart } from '../packages/tasks/src/model.ts';
import { extractReferences } from '../packages/knowledge/src/references.ts';

const block = (uid: string, text: string, extra: Partial<GraphBlock> = {}): GraphBlock => ({ uid, text, ...extra });

test('local dates validate month lengths, ordinals and leap-day/year boundaries', () => {
  assert.equal(parseDate('[[December 31st, 2026]]'), '2026-12-31');
  assert.equal(parseDate('Dec 1st, 2026'), '2026-12-01');
  assert.equal(parseDate('2024-02-29'), '2024-02-29');
  assert.equal(parseDate('2026-02-29'), undefined);
  assert.equal(parseDate('2026-02-30'), undefined);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
  assert.equal(weekStart('2027-01-01', 0), '2026-12-27');
});

test('only native or imported task markers at the start create a task', () => {
  const tasks = readTasks([block('a', '{{[[TODO]]}} Read #books'), block('b', 'Discuss {{[[TODO]]}} syntax'), block('c', 'DONE Imported'), block('d', 'NOW Running'), block('e', '{{DONE}} Old')]);
  assert.deepEqual(tasks.map(task => [task.uid, task.state]), [['a', 'TODO'], ['c', 'DONE'], ['d', 'NOW'], ['e', 'DONE']]);
  assert.deepEqual(tasks[0].tags, ['books']);
});

test('native inline schedule overrides direct-child schedule and DNP dates', () => {
  const tasks = readTasks([
    block('a', '{{[[TODO]]}} A\nscheduled:: [[January 2nd, 2027]]', { pageTitle: 'December 1st, 2026' }),
    block('date', 'scheduled:: 2026-12-15', { parentUid: 'a' }),
    block('b', '{{[[TODO]]}} B', { pageTitle: 'December 1st, 2026' }),
    block('bdate', 'scheduled:: 2026-12-07', { parentUid: 'b' }),
    block('c', '{{[[TODO]]}} C\nscheduled:: none', { pageTitle: 'December 1st, 2026' }),
    block('d', '{{[[TODO]]}} D\nscheduled:: invalid', { pageTitle: 'December 1st, 2026' }),
  ]);
  assert.deepEqual(tasks.map(task => task.date), ['2027-01-02', '2026-12-07', undefined, undefined]);
});

test('unordered ancestry does not make a grandchild attribute belong to an outer task', () => {
  const tasks = readTasks([
    block('outer', '{{[[TODO]]}} Outer'),
    block('inner', '{{[[TODO]]}} Inner', { parentUid: 'outer', parents: ['page', 'outer'] }),
    block('date', 'scheduled:: 2026-12-07', { parentUid: 'inner', parents: ['outer', 'page', 'inner'] }),
  ]);
  assert.equal(tasks[0].date, undefined); assert.equal(tasks[1].date, '2026-12-07');
});

test('filters combine state, date, source page, tags, text and priority without duplicate UIDs', () => {
  const source = block('a', '{{[[TODO]]}} [#A] Read #[[books]]\nscheduled:: 2026-12-01', { pageTitle: 'Plans' });
  const tasks = readTasks([source, source, block('b', '{{[[DONE]]}} Other #books\nscheduled:: 2026-12-01'), block('c', '{{[[TODO]]}} Later\nscheduled:: 2026-12-09')]);
  assert.equal(tasks.length, 3);
  assert.deepEqual(filterTasks(tasks, { state: 'open', page: 'Plans', tag: 'books', query: 'read', start: '2026-12-01', end: '2026-12-07', priority: 'A' }).map(task => task.uid), ['a']);
});

test('completion preserves user content and schedule and is idempotent', () => {
  const raw = '{{[[TODO]]}} Read ((source))\nscheduled:: 2026-12-01\nNote: preserve me';
  const first = completeTaskText(raw, true, new Date('2026-12-01T10:00:00Z'));
  assert.equal(first, '{{[[DONE]]}} Read ((source))\nscheduled:: 2026-12-01\nNote: preserve me\ncompleted:: 2026-12-01T10:00:00.000Z');
  assert.equal(completeTaskText(first, true, new Date('2026-12-02T10:00:00Z')), first);
  assert.match(completeTaskText(first, false, new Date()), /^\{\{\[\[TODO\]\]\}\} Read/);
  // Regression: reopening left `completed:: none` in the block; it must remove the timestamp line.
  assert.equal(completeTaskText(first, false, new Date()), '{{[[TODO]]}} Read ((source))\nscheduled:: 2026-12-01\nNote: preserve me');
  assert.throws(() => upsertAttribute('x\nscheduled:: a\nscheduled:: b', 'scheduled', 'c'), /Duplicate/);
});

test('mutations reread the source and perform one atomic block update', async () => {
  const state = { text: '{{[[TODO]]}} User edit made after dashboard load\nnotes:: keep', writes: [] as string[] };
  const roam = {
    getBlock: async () => block('source', state.text),
    updateBlock: async (_uid: string, text: string) => { state.text = text; state.writes.push(text); },
    todayTitle: () => 'December 7th, 2026',
  } as unknown as RoamClient;
  await scheduleTask(roam, 'source', '2026-12-07');
  await completeTask(roam, 'source', true);
  assert.equal(state.writes.length, 2);
  assert.match(state.text, /User edit made after dashboard load/);
  assert.match(state.text, /scheduled:: \[\[December 7th, 2026\]\]/);
  assert.match(state.text, /notes:: keep/);
  await scheduleTask(roam, 'source');
  assert.match(state.text, /scheduled:: none/);
});

test('activity distinguishes creation, last edit and real recorded completion; empty days remain zero', () => {
  const created = new Date(2026, 11, 1, 23, 59).getTime(), edited = new Date(2026, 11, 2, 1).getTime();
  const blocks = [block('a', 'plain note', { created, edited }), block('b', '{{[[DONE]]}} Completed\ncompleted:: 2026-12-03T12:00:00Z', { created }), block('c', '{{[[DONE]]}} Legacy done', { edited })];
  assert.equal(activityDays(blocks, 'created', '2026-12-01', '2026-12-04').days[0].count, 2);
  assert.equal(activityDays(blocks, 'edited', '2026-12-01', '2026-12-04').days[1].count, 2);
  const done = activityDays(blocks, 'completed', '2026-12-01', '2026-12-04');
  assert.equal(done.missingTimestamps, 1);
  assert.equal(done.days.find(day => day.date === dateKey(new Date('2026-12-03T12:00:00Z')))?.count, 1);
  assert.equal(done.days[3].count, 0);
  assert.equal(activityDays([blocks[0], blocks[0]], 'created', '2026-12-01', '2026-12-01').days[0].count, 1);
});

test('task tags agree exactly with A6, ignoring code, escapes and link URL fragments', () => {
  const text = '{{[[TODO]]}} #Real, #[[中文 [[嵌套]] 标签]] \\#escaped `#inline` [link](https://example.test/#fragment)\n```js\n#code\n```\n#Real #second';
  assert.deepEqual(extractTags(text), [...new Set(extractReferences(text).filter(ref => ref.kind === 'tag').map(ref => ref.value))]);
  assert.deepEqual(extractTags(text), ['Real', '中文 [[嵌套]] 标签', 'second']);
});

test('code examples do not become scheduling, completion or priority metadata', () => {
  const text = '{{[[DONE]]}} Example `[#A]`\n```\nscheduled:: 2026-12-20\ncompleted:: 2026-12-01T00:00:00Z\n```';
  const task = readTasks([block('example', text, { pageTitle: 'December 2nd, 2026' })])[0];
  assert.equal(task.date, '2026-12-02'); assert.equal(task.priority, ''); assert.equal(task.completedAt, undefined);
  const changed = upsertAttribute(text, 'scheduled', '2026-12-03');
  assert.ok(changed.includes('scheduled:: 2026-12-20\ncompleted:: 2026-12-01T00:00:00Z\n```'));
  assert.ok(changed.endsWith('scheduled:: 2026-12-03'));
  assert.throws(() => upsertAttribute('{{[[TODO]]}} Example\n```\ncode', 'scheduled', '2026-12-03'), /code fence/);
});

test('nested task attributes stay on their own task and canonical child rows replace shallow snapshots', () => {
  const tasks = readTasks([
    block('parent', '{{[[TODO]]}} Parent', { children: [block('date', 'scheduled:: 2026-12-02')] }),
    block('child', '{{[[TODO]]}} Child\nscheduled:: 2026-12-10', { parentUid: 'parent' }),
    block('date', 'scheduled:: 2026-12-03', { parentUid: 'parent' }),
  ]);
  assert.equal(tasks.find(task => task.uid === 'parent')?.date, '2026-12-03');
  assert.equal(tasks.find(task => task.uid === 'child')?.date, '2026-12-10');
  const independent = readTasks([block('outer', '{{[[TODO]]}} Outer'), block('inner', '{{[[TODO]]}} Inner\nscheduled:: 2026-12-10', { parentUid: 'outer' })]);
  assert.equal(independent[0].date, undefined);
});

test('completion history requires valid zoned timestamps rather than normalized or guessed dates', () => {
  assert.equal(completionTimestamp('2026-12-01T12:30:00+08:00'), Date.parse('2026-12-01T04:30:00Z'));
  for (const value of ['2026-02-30T12:00:00Z', '2026-12-01T25:00:00Z', '2026-12-01', '5', 'none']) assert.equal(completionTimestamp(value), undefined, value);
  const result = activityDays([block('bad', '{{[[DONE]]}} Bad\ncompleted:: 2026-02-30T12:00:00Z')], 'completed', '2026-03-01', '2026-03-03');
  assert.equal(result.missingTimestamps, 1); assert.equal(result.days.reduce((sum, day) => sum + day.count, 0), 0);
});

test('idempotent mutations do not manufacture new edit activity', async () => {
  let writes = 0;
  const text = '{{[[DONE]]}} Existing\ncompleted:: 2026-12-01T01:00:00Z\nscheduled:: [[December 7th, 2026]]';
  const roam = { getBlock: async () => block('same', text), updateBlock: async () => { writes++; }, todayTitle: () => 'December 7th, 2026' } as unknown as RoamClient;
  await completeTask(roam, 'same', true); await scheduleTask(roam, 'same', '2026-12-07');
  assert.equal(writes, 0);
  assert.equal(parseDate('0099-01-02'), '0099-01-02');
});

test('civil schedule dates survive DST and completion activity uses the actual local day', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(addDays('2026-03-07', 1), '2026-03-08');
    assert.equal(addDays('2026-03-08', 1), '2026-03-09');
    const result = activityDays([block('local', '{{[[DONE]]}} Near midnight\ncompleted:: 2026-03-08T04:30:00Z')], 'completed', '2026-03-07', '2026-03-09');
    assert.deepEqual(result.days.map(day => day.count), [1, 0, 0]);
    process.env.TZ = 'Pacific/Auckland';
    assert.equal(addDays('2026-09-27', 1), '2026-09-28');
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

// (seen in Roam) heatmap day details listed "{{[[DONE]]}} Reply to beta feedback" instead of a readable title.
test('activity source labels show a checkbox instead of the raw task macro', async () => {
  const { blockLabel } = await import('../packages/tasks/src/model.ts');
  assert.equal(blockLabel('{{[[DONE]]}} Reply to beta feedback #engineering\ncompleted:: 2026-11-30T09:15:00-07:00'), '☑ Reply to beta feedback #engineering');
  assert.equal(blockLabel('{{[[TODO]]}} Write release notes'), '☐ Write release notes');
  assert.equal(blockLabel('Plain block'), 'Plain block');
});
