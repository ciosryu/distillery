import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// [결정 #525] 대리 판 막힘 ① — 「이번 달 소식」 겹창은 탭과 무관하게 그린다(App.tsx). 증류소 탭(MvpHome)에만 두면 다른 탭에서 진행할 때 뜨지 않는다
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf-8');
describe('이번 달 소식 겹창 자리', () => {
  it('App에서 한 번 그리고, 증류소 탭은 다시 그리지 않는다', () => {
    expect(src('../App.tsx')).toMatch(/<TurnBrief \/>/);
    expect(src('./MvpHome.tsx')).not.toMatch(/<TurnBrief \/>/);
  });
});
