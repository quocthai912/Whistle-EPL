import { useEffect, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { AdminSelect } from '../accounts/AdminSelect';
import { readPage } from './public-api';
import css from './PublicLookup.module.css';

export function ClubFilter({
  source = 'schedule',
  seasonId,
  value,
  onChange,
}: {
  source?: 'schedule' | 'clubs';
  seasonId: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const { client } = useSession();
  const [options, setOptions] = useState<{ value: string; label: string }[]>();
  const [attempt, retry] = useState(0);
  const [changed, announce] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const names = new Map<string, string>();
      let basis: string | undefined;
      for (let page = 1; ; page++) {
        const result = await readPage(
          client,
          {
            collection: source,
            seasonId,
            query: { page, pageSize: 100, sort: source === 'clubs' ? 'nameAsc' : 'roundAsc' },
          },
          page,
          controller.signal,
          basis,
        );
        if (controller.signal.aborted) return;
        for (const row of result.data)
          for (const team of 'homeClub' in row ? [row.homeClub, row.awayClub] : [row])
            names.set(team.id, team.name);
        basis = result.meta.readBasis;
        if (page * 100 >= result.meta.total) break;
      }
      setOptions(
        Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
          a.label.localeCompare(b.label, 'vi'),
        ),
      );
    }
    void load()
      .catch(async (error) => {
        if (!controller.signal.aborted && error.code === 'BASIS_CHANGED') {
          announce(true);
          await load();
        } else throw error;
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [client, seasonId, attempt, source]);
  return (
    <div className={css.clubFilterWrap}>
      <AdminSelect
        label="Câu lạc bộ"
        searchable
        hideLabel={false}
        value={value}
        options={[
          { value: '', label: 'Tất cả CLB' },
          ...(options ?? []),
          ...(value && !options?.some((o) => o.value === value)
            ? [{ value, label: options ? 'CLB ngoài danh sách' : 'CLB đã chọn' }]
            : []),
        ]}
        onChange={onChange}
      />
      {changed && <small role="status">Danh sách CLB đã thay đổi.</small>}
      {failed && (
        <button
          type="button"
          className={css.clubFilterRetry}
          onClick={() => {
            fail(false);
            retry((n) => n + 1);
          }}
        >
          Tải lại danh sách CLB
        </button>
      )}
    </div>
  );
}
