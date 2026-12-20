import test from 'node:test';
import assert from 'node:assert/strict';
import { TowerGesture } from './gesture';

type Point = [number, number, number];

function trace(...points: Point[]) {
  const gesture = new TowerGesture({ pointerId: 1, clientX: 0, clientY: 0, timeStamp: 0 });
  return points.map(([clientX, clientY, timeStamp], i) =>
    gesture.update({ pointerId: 1, clientX, clientY, timeStamp }, i === points.length - 1),
  ).filter(action => action !== null);
}

test('下滑起手先向侧面划弧可以甩落，偏斜过大时不锁砖', () => {
  for (const side of [-1, 1]) {
    assert.deepEqual(trace([32 * side, 8, 18], [48 * side, 55, 35], [86 * side, 144, 76]), ['drop']);
    assert.deepEqual(trace([8, 28, 32], [40 * side, 67, 66], [72 * side, 92, 103]), []);
  }
});

test('采样稀疏时也根据抬手位置区分快甩、慢短滑与横移', () => {
  assert.deepEqual(trace([16, 44, 80]), []);
  assert.deepEqual(trace([16, 44, 300]), []);
  assert.deepEqual(trace([34, 64, 400]), []);
  assert.deepEqual(trace([-65, 11, 22]), [2]);
});

test('横滑锁定后实时转塔，反向保留格距，末尾下偏也不瞬降', () => {
  assert.deepEqual(trace([31, 4, 44], [90, 27, 77], [52, 92, 115], [48, 125, 132]), [-1, -2, 1]);
});

test('明显滑动后返回原点、上滑和模糊的对角线都不触发点按或瞬降', () => {
  assert.deepEqual(trace([6, 8, 60]), ['rotate']);
  assert.deepEqual(trace([22, 2, 32], [0, 0, 90]), []);
  assert.deepEqual(trace([42, -100, 110]), []);
  assert.deepEqual(trace([32, 31, 60], [89, 94, 124]), []);
  assert.deepEqual(trace([78, 59, 90]), []);
});

test('只跟踪开始手势的指针', () => {
  const start = { pointerId: 1, clientX: 0, clientY: 0, timeStamp: 0 };
  const gesture = new TowerGesture(start);
  assert.ok(gesture.owns(start));
  assert.ok(!gesture.owns({ ...start, pointerId: 2 }));
});

test('下滑后改向，按转弯后的横向距离实时转塔，松手绝不再降', () => {
  for (const side of [-1, 1]) {
    assert.deepEqual(trace([0, 105, 60], [31 * side, 110, 85], [61 * side, 140, 120]), [-side, -side]);
    assert.deepEqual(trace([0, 90, 55], [18 * side, 92, 76]), []);
    assert.deepEqual(trace([0, 120, 75], [35 * side, 124, 90]), [-side]);
    assert.deepEqual(trace([0, 120, 75], [12 * side, 124, 170], [23 * side, 124, 270], [31 * side, 124, 370]), [-side]);
  }
});

test('仅快速明确的下甩落块，停住、慢拖、回拉和斜滑均不落块', () => {
  assert.deepEqual(trace([19, 71, 92]), ['drop']);
  assert.deepEqual(trace([0, 92, 70], [0, 92, 250]), []);
  assert.deepEqual(trace([0, 106, 55], [0, 85, 90]), []);
  assert.deepEqual(trace([0, 145, 510]), []);
  assert.deepEqual(trace([36, 52, 44], [82, 102, 85]), []);
});

test('手指不离屏就能看到下落，转向后不再跟随下滑', () => {
  const gesture = new TowerGesture({ pointerId: 1, clientX: 0, clientY: 0, timeStamp: 0 });
  const move = (clientX: number, clientY: number, timeStamp: number) =>
    gesture.update({ pointerId: 1, clientX, clientY, timeStamp }, false);
  move(1, 9, 10);
  assert.equal(gesture.previewRows, 0);
  move(2, 22, 18);
  assert.ok(gesture.previewRows > 0);
  move(3, 92, 54);
  assert.equal(gesture.previewRows, 3);
  assert.equal(move(35, 92, 70), -1);
  assert.equal(gesture.previewRows, 0);
  move(35, 160, 95);
  assert.equal(gesture.previewRows, 0);
});
