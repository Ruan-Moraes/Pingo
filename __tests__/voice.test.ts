import { engineRate, rankVoices, speakable } from '../src/shared/audio/voice';

describe('speakable', () => {
  it('reads m:ss durations and multiplication naturally (pt)', () => {
    expect(speakable('Tabata 8 × 0:20 / 0:10', 'pt-BR')).toBe('Tabata 8 por 20 segundos, 10 segundos.');
    expect(speakable('Descanse. A seguir: Corrida · 1:30', 'pt-BR')).toBe('Descanse. A seguir: Corrida, 1 minuto e 30 segundos.');
  });
  it('expands unit abbreviations and keeps acronyms', () => {
    expect(speakable('HIIT 4 min', 'en-US')).toBe('HIIT 4 minutes.');
    expect(speakable('AGACHAMENTO 30 s', 'pt-BR')).toBe('Agachamento 30 segundos.');
  });
  it('leaves countdown digits untouched and strips emoji', () => {
    expect(speakable('3', 'pt-BR')).toBe('3');
    expect(speakable('Vai! 💪', 'pt-BR')).toBe('Vai!');
  });
  it('does not treat a letter x inside words as "by"', () => {
    expect(speakable('Box 3', 'en-US')).toBe('Box 3.');
  });
});

describe('rankVoices', () => {
  const v = (identifier: string, language: string, quality = 'Default') => ({ identifier, name: identifier, language, quality });
  it('prefers the exact locale and higher quality, dropping novelty voices', () => {
    const ranked = rankVoices(
      [
        v('com.apple.eloquence.pt-BR.Grandpa', 'pt-BR'),
        v('com.apple.voice.compact.pt-PT.Joana', 'pt-PT'),
        v('com.apple.voice.compact.pt-BR.Luciana', 'pt-BR'),
        v('com.apple.voice.enhanced.pt-BR.Luciana', 'pt-BR', 'Enhanced'),
        v('com.apple.voice.compact.en-US.Samantha', 'en-US'),
      ],
      'pt-BR',
    );
    expect(ranked.map((x) => x.identifier)).toEqual([
      'com.apple.voice.enhanced.pt-BR.Luciana',
      'com.apple.voice.compact.pt-BR.Luciana',
      'com.apple.voice.compact.pt-PT.Joana',
    ]);
  });
  it('prefers offline Android voices over network ones', () => {
    const ranked = rankVoices([v('pt-br-x-afs-network', 'pt-BR'), v('pt-br-x-afs-local', 'pt-BR')], 'pt-BR');
    expect(ranked[0]!.identifier).toBe('pt-br-x-afs-local');
  });
});

describe('engineRate', () => {
  it('speaks slower than the engine default and stays in range', () => {
    expect(engineRate(1, 'android')).toBeLessThan(1);
    expect(engineRate(1, 'ios')).toBeLessThan(1);
    expect(engineRate(0.1, 'ios')).toBe(0.4);
    expect(engineRate(3, 'android')).toBe(1.4);
  });
});
