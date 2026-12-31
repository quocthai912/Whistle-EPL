import { AdminSelect } from '../accounts/AdminSelect';
import type { ReportContent, ReportDetail } from './results-model';
import css from './Results.module.css';

export function ReportParticipants({
  detail,
  candidate,
  editable,
  edit,
}: {
  detail: ReportDetail;
  candidate: ReportContent;
  editable: boolean;
  edit: (patch: ReportContent) => void;
}) {
  const appearances = candidate.appearances ?? [];
  const players = detail.choices.players;
  function playerName(id: string) {
    const saved = detail.appearances?.find((p) => p.playerId === id) as
      (NonNullable<ReportContent['appearances']>[number] & { recordedName?: string }) | undefined;
    return (
      saved?.recordedName ||
      players.find((p) => p.playerId === id)?.name ||
      'Cầu thủ trong biên bản đã lưu'
    );
  }
  return (
    <>
      <section aria-label="Cầu thủ tham dự" className={css.page}>
        <h3>Cầu thủ tham dự</h3>
        {!detail.actualKickoff && (
          <p>Ghi nhận hoặc lưu giờ bắt đầu để tải đăng ký và danh mục tại thời điểm thi đấu.</p>
        )}
        {[detail.match.homeClub, detail.match.awayClub].map((club) => (
          <div key={club.id} className={css.page}>
            <strong>
              {club.abbreviation} · {club.name}
            </strong>
            {editable && (
              <AdminSelect
                label={`Thêm cầu thủ ${club.abbreviation}`}
                hideLabel={false}
                value=""
                disabled={!editable}
                options={[
                  { value: '', label: 'Chọn cầu thủ theo đăng ký' },
                  ...players
                    .filter(
                      (p) =>
                        p.clubId === club.id && !appearances.some((a) => a.playerId === p.playerId),
                    )
                    .map((p) => ({
                      value: p.registrationVersionId,
                      label: `${p.shirtNumber} · ${p.name} (${p.code})`,
                    })),
                ]}
                onChange={(id) => {
                  const player = players.find((p) => p.registrationVersionId === id);
                  if (player)
                    edit({
                      appearances: [
                        ...appearances,
                        {
                          playerId: player.playerId,
                          clubId: player.clubId,
                          registrationVersionId: player.registrationVersionId,
                          matchPositionCode: 'GK',
                        },
                      ],
                    });
                }}
              />
            )}
            <div className={css.tableScroll}>
              <table
                className={`${css.table} ${css.participants}`}
                aria-label={`Cầu thủ ${club.abbreviation}`}
              >
                <thead>
                  <tr>
                    <th>Cầu thủ</th>
                    <th>Số áo đăng ký</th>
                    <th>Vị trí thi đấu</th>
                    {editable && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {appearances
                    .filter((a) => a.clubId === club.id)
                    .map((a) => {
                      const saved = detail.appearances?.find((p) => p.playerId === a.playerId) as
                        (typeof a & { shirtNumber?: number }) | undefined;
                      return (
                        <tr key={a.playerId}>
                          <td>{playerName(a.playerId)}</td>
                          <td>
                            {players.find(
                              (p) => p.registrationVersionId === a.registrationVersionId,
                            )?.shirtNumber ??
                              saved?.shirtNumber ??
                              'Chưa xác minh'}
                          </td>
                          <td>
                            <AdminSelect
                              label={`Vị trí ${playerName(a.playerId)}`}
                              value={a.matchPositionCode}
                              disabled={!editable}
                              options={detail.choices.positions.map((p) => ({
                                value: p.code,
                                label: `${p.code} · ${p.name}`,
                              }))}
                              onChange={(code) =>
                                edit({
                                  appearances: appearances.map((p) =>
                                    p.playerId === a.playerId
                                      ? { ...p, matchPositionCode: code }
                                      : p,
                                  ),
                                })
                              }
                            />
                          </td>
                          {editable && (
                            <td>
                              <button
                                type="button"
                                disabled={
                                  (candidate.goals ?? []).some(
                                    (g) => g.appearancePlayerId === a.playerId,
                                  ) ||
                                  (candidate.cards ?? []).some(
                                    (g) => g.appearancePlayerId === a.playerId,
                                  )
                                }
                                onClick={() =>
                                  edit({
                                    appearances: appearances.filter(
                                      (p) => p.playerId !== a.playerId,
                                    ),
                                  })
                                }
                              >
                                Bỏ cầu thủ {playerName(a.playerId)}
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  {!appearances.some((a) => a.clubId === club.id) && (
                    <tr>
                      <td colSpan={editable ? 4 : 3}>Chưa có cầu thủ tham dự.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>
      {(['goals', 'cards'] as const).map((kind) => {
        const goal = kind === 'goals';
        const events = candidate[kind] ?? [];
        const types = goal ? detail.choices.goalTypes : detail.choices.cardTypes;
        const title = goal ? 'Bàn thắng' : 'Thẻ phạt';
        function add() {
          const appearance = appearances[0],
            type = types.find((t) => t.enabled);
          if (!appearance || !type) return;
          const event = {
            clientKey: crypto.randomUUID(),
            appearancePlayerId: appearance.playerId,
            mainMinute: 1,
            addedMinute: 0,
          };
          edit(
            goal
              ? { goals: [...(candidate.goals ?? []), { ...event, goalTypeId: type.id }] }
              : { cards: [...(candidate.cards ?? []), { ...event, cardTypeId: type.id }] },
          );
        }
        function change(index: number, patch: Record<string, string | number>) {
          if (goal)
            edit({
              goals: (candidate.goals ?? []).map((e, n) => (n === index ? { ...e, ...patch } : e)),
            });
          else
            edit({
              cards: (candidate.cards ?? []).map((e, n) => (n === index ? { ...e, ...patch } : e)),
            });
        }
        return (
          <section key={kind} aria-label={title} className={css.page}>
            <div className={css.heading}>
              <h3>{title}</h3>
              {editable && (
                <button
                  type="button"
                  disabled={!appearances.length || !types.some((t) => t.enabled)}
                  onClick={add}
                >
                  Thêm {goal ? 'bàn thắng' : 'thẻ phạt'}
                </button>
              )}
            </div>
            <div className={css.tableScroll}>
              <table className={`${css.table} ${css.events}`} aria-label={title}>
                <thead>
                  <tr>
                    <th>Cầu thủ</th>
                    <th>Loại sự kiện</th>
                    <th>Phút</th>
                    <th>Bù giờ</th>
                    {editable && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {events
                    .map((event, sourceIndex) => ({ event, sourceIndex }))
                    .sort(
                      (left, right) =>
                        left.event.mainMinute - right.event.mainMinute ||
                        left.event.addedMinute - right.event.addedMinute,
                    )
                    .map(({ event: e, sourceIndex: n }) => {
                      const typeId = 'goalTypeId' in e ? e.goalTypeId : e.cardTypeId;
                      return (
                        <tr key={e.id ?? e.clientKey ?? n}>
                          <td>
                            <AdminSelect
                              label={`Cầu thủ ${title.toLowerCase()} ${n + 1}`}
                              value={e.appearancePlayerId}
                              disabled={!editable}
                              options={appearances.map((a) => ({
                                value: a.playerId,
                                label: playerName(a.playerId),
                              }))}
                              onChange={(id) => change(n, { appearancePlayerId: id })}
                            />
                          </td>
                          <td>
                            <AdminSelect
                              label={`Loại ${title.toLowerCase()} ${n + 1}`}
                              value={typeId}
                              disabled={!editable}
                              options={types
                                .filter((t) => t.enabled || t.id === typeId)
                                .map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` }))}
                              onChange={(id) =>
                                change(n, { [goal ? 'goalTypeId' : 'cardTypeId']: id })
                              }
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Phút ${title.toLowerCase()} ${n + 1}`}
                              type="number"
                              min={1}
                              max={90}
                              value={e.mainMinute}
                              onChange={(ev) => change(n, { mainMinute: Number(ev.target.value) })}
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Bù giờ ${title.toLowerCase()} ${n + 1}`}
                              type="number"
                              min={0}
                              value={e.addedMinute}
                              onChange={(ev) => change(n, { addedMinute: Number(ev.target.value) })}
                            />
                            <span>
                              {e.mainMinute}
                              {e.addedMinute > 0 ? `+${e.addedMinute}` : ''}
                            </span>
                          </td>
                          {editable && (
                            <td>
                              <button
                                type="button"
                                onClick={() =>
                                  edit(
                                    goal
                                      ? { goals: (candidate.goals ?? []).filter((_, i) => i !== n) }
                                      : {
                                          cards: (candidate.cards ?? []).filter((_, i) => i !== n),
                                        },
                                  )
                                }
                              >
                                Bỏ {title.toLowerCase()} {n + 1}
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  {!events.length && (
                    <tr>
                      <td colSpan={editable ? 5 : 4}>Chưa có {title.toLowerCase()}.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}
