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

test('下滑跨过数个横向格距，或起手先向侧面划弧，都只瞬降一次', () => {
  for (const side of [-1, 1]) {
    assert.deepEqual(trace([32 * side, 8, 18], [48 * side, 55, 35], [86 * side, 144, 76]), ['drop']);
    assert.deepEqual(trace([8, 28, 32], [40 * side, 67, 66], [72 * side, 92, 103]), ['drop']);
  }
});

test('采样稀疏时也根据抬手位置区分快甩、慢短滑与横移', () => {
  assert.deepEqual(trace([16, 44, 80]), ['drop']);
  assert.deepEqual(trace([16, 44, 300]), []);
  assert.deepEqual(trace([34, 64, 400]), ['drop']);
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
