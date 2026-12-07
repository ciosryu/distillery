import { departedRivals, playerRank, rivalBoard, rivalBoardOn } from '../../sim/rivalBoard';
import { monthLabel } from '../../sim/util';
import { useGame } from '../../store/game';
import { won } from '../format';
import { Badge, Card, Table, Td } from '../kit';

// 업계 순위 ([결정 #468] · P-REV-5, 파트 META — 검토 세션 초안 #1342 `abdc47c`에서 옮김) — 대시보드 탭. 증류소 탭에는 넣지 않는다(이미 7화면 — review-2026-12-02.md §5.1).
// 가상 증류소와 「최근 12개월 매출」만 견준다. 수요 · 판매에는 닿지 않는다(rivalShare = 0).

export function RivalBoardCard() {
  const s = useGame((g) => g.state);
  if (!rivalBoardOn(s)) return null;
  const rows = rivalBoard(s);
  const rank = playerRank(s);
  const gone = departedRivals(s);
  const meMonths = Math.min(12, s.history.reports.length);
  const trend = rank.yearAgo == null ? '' : rank.yearAgo > rank.now ? ` · 작년 이맘때 ${rank.yearAgo}위에서 올라옴` : rank.yearAgo < rank.now ? ` · 작년 이맘때 ${rank.yearAgo}위에서 내려감` : ' · 작년 이맘때와 같음';
  return (
    <Card title={`업계 순위 — 국내 크래프트 증류소 · 우리 ${rank.now}위 / ${rank.total}곳${trend}`}>
      <Table head={['순위', '증류소', '문 연 해', '최근 12개월 매출', '최근 소식']}>
        {rows.map((r) => (
          <tr key={r.id} className={r.isPlayer ? 'bg-amber-50 dark:bg-amber-950/40' : ''}>
            <Td>{r.rank}</Td>
            <Td>
              <span className={r.isPlayer ? 'font-semibold' : ''}>{r.nameKo}</span> {r.isPlayer && <Badge tone="info">우리</Badge>}
              <div className="text-xs text-stone-500 dark:text-stone-400">{r.place}</div>
            </Td>
            <Td>{r.foundedYear}</Td>
            <Td right>{won(r.revenue12)}{r.isPlayer && meMonths < 12 ? ` (${meMonths}개월)` : ''}</Td>
            <Td className="text-xs text-stone-600 dark:text-stone-300">{r.latestNews ? `${monthLabel(s.startYear, r.latestNews.month)} — ${r.latestNews.text}` : '—'}</Td>
          </tr>
        ))}
      </Table>
      {gone.map((g) => (
        <p key={g.nameKo} className="mt-2 text-xs text-stone-600 dark:text-stone-300">순위에서 빠진 곳 — {g.nameKo}: {monthLabel(s.startYear, g.month)} {g.text}</p>
      ))}
      <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">가상의 증류소다. 순위는 매출을 견줄 뿐 — 이 증류소들은 우리 수요 · 판매 값에 닿지 않는다.</p>
    </Card>
  );
}
