import { entryKeyboard, entrySuffix, entryToText, parseEntry } from '@/shared/lib/stepperEntry';

describe('Typing a stepper value', () => {
  it('integers: digits only, never negative', () => {
    expect(parseEntry({ kind: 'integer' }, '1996')).toBe(1996);
    expect(parseEntry({ kind: 'integer' }, ' 8 ')).toBe(8);
    expect(parseEntry({ kind: 'integer' }, '-3')).toBeNull();
    expect(parseEntry({ kind: 'integer' }, '2.5')).toBeNull();
    expect(parseEntry({ kind: 'integer' }, 'abc')).toBeNull();
    expect(parseEntry({ kind: 'integer' }, '')).toBeNull();
    expect(entryToText({ kind: 'integer' }, 8, 'pt-BR')).toBe('8');
  });

  it('decimals: comma or dot, rounded, never negative', () => {
    const kg = { kind: 'decimal', decimals: 1, suffix: 'kg' } as const;
    expect(parseEntry(kg, '70,5')).toBe(70.5);
    expect(parseEntry(kg, '70.55')).toBe(70.6);
    expect(parseEntry(kg, '72')).toBe(72);
    expect(parseEntry(kg, '-70')).toBeNull();
    expect(parseEntry(kg, '7a')).toBeNull();
    expect(entryToText(kg, 70.5, 'pt-BR')).toBe('70,5');
    expect(entryToText(kg, 70, 'en-US')).toBe('70');
    expect(entrySuffix(kg)).toBe('kg');
    expect(entryKeyboard(kg)).toBe('decimal-pad');
  });

  it('durations: timer-keypad digits or m:ss', () => {
    const d = { kind: 'duration' } as const;
    expect(parseEntry(d, '45')).toBe(45);
    expect(parseEntry(d, '130')).toBe(90);
    expect(parseEntry(d, '1000')).toBe(600);
    expect(parseEntry(d, '1:30')).toBe(90);
    expect(parseEntry(d, '0:05')).toBe(5);
    expect(parseEntry(d, '1:75')).toBeNull();
    expect(parseEntry(d, '175')).toBeNull();
    expect(parseEntry(d, '-10')).toBeNull();
    expect(entryToText(d, 90, 'pt-BR')).toBe('1:30');
    expect(entryKeyboard(d)).toBe('number-pad');
  });

  it('clock times: hours, hhmm or hh:mm, within a day', () => {
    const c = { kind: 'clock' } as const;
    expect(parseEntry(c, '7')).toBe(7 * 60);
    expect(parseEntry(c, '22')).toBe(22 * 60);
    expect(parseEntry(c, '730')).toBe(7 * 60 + 30);
    expect(parseEntry(c, '2215')).toBe(22 * 60 + 15);
    expect(parseEntry(c, '22:15')).toBe(22 * 60 + 15);
    expect(parseEntry(c, '24')).toBeNull();
    expect(parseEntry(c, '2260')).toBeNull();
    expect(entryToText(c, 7 * 60 + 5, 'pt-BR')).toBe('07:05');
  });

  it('volumes: typed in the user unit, stored in ml', () => {
    expect(parseEntry({ kind: 'volume', unit: 'ml' }, '350')).toBe(350);
    expect(parseEntry({ kind: 'volume', unit: 'L' }, '1,5')).toBe(1500);
    expect(parseEntry({ kind: 'volume', unit: 'fl_oz' }, '12')).toBe(355);
    expect(parseEntry({ kind: 'volume', unit: 'ml' }, '0')).toBeNull();
    expect(parseEntry({ kind: 'volume', unit: 'ml' }, '-200')).toBeNull();
    expect(entryToText({ kind: 'volume', unit: 'L' }, 1500, 'pt-BR')).toBe('1,5');
    expect(entryToText({ kind: 'volume', unit: 'ml' }, 350, 'pt-BR')).toBe('350');
    expect(entryKeyboard({ kind: 'volume', unit: 'ml' })).toBe('number-pad');
    expect(entryKeyboard({ kind: 'volume', unit: 'L' })).toBe('decimal-pad');
  });
});
