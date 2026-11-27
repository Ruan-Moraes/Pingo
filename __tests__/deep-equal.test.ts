import { deepEqual } from '@/shared/lib/deepEqual';

describe('deepEqual (PERF-004)', () => {
  it('matches equal plain data regardless of key order', () => {
    expect(deepEqual({ a: 1, b: [1, { c: 'x' }] }, { b: [1, { c: 'x' }], a: 1 })).toBe(true);
    expect(deepEqual(new Date(5), new Date(5))).toBe(true);
    expect(deepEqual(null, null)).toBe(true);
  });

  it('spots any difference', () => {
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(deepEqual([1], { 0: 1 })).toBe(false);
    expect(deepEqual({ logs: [{ id: 'x', volumeMl: 250 }] }, { logs: [{ id: 'x', volumeMl: 300 }] })).toBe(false);
    expect(deepEqual(new Date(5), new Date(6))).toBe(false);
    expect(deepEqual(null, {})).toBe(false);
  });
});
