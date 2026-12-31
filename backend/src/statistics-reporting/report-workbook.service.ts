import { stream } from 'exceljs';
import type { Writable } from 'node:stream';
import type { CompetitionReport } from './report-preview.service';

export const workbookMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const stakes: Record<string, string> = {
  CHAMPION: 'Vô địch',
  QUALIFICATION: 'Dự cúp',
  RELEGATION: 'Xuống hạng',
};
const standings = ['Hạng', 'Đội', 'Trận', 'Thắng', 'Hòa', 'Thua', 'BT', 'BB', 'HS', 'Điểm'];
const scorers = ['STT', 'Tên cầu thủ', 'Tên đội', 'Loại đăng ký', 'Tổng số bàn thắng'];

function safeText(value: string) {
  if (
    value.length > 32767 ||
    [...value].some((char) => {
      const code = char.codePointAt(0)!;
      return (code < 32 && ![9, 10, 13].includes(code)) || code === 65534 || code === 65535;
    })
  )
    throw new Error('Unsupported spreadsheet text.');
  return value;
}

// Leave room for wide glyphs so Excel wraps only at the shared line breaks.
function labelWidth(label: string) {
  return label.split('\n').reduce((width, line) => Math.max(width, 4 + 2.2 * [...line].length), 0);
}

const maxRowHeight = 409;
const rowHeight = (lines: number) => lines * 17 + 6;

function wrappedLines(text: string, width: number) {
  return text
    .split('\n')
    .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / (width * 0.7))), 0);
}

// Split between entries. Isolate wrapping name/club pairs so the next pair
// starts at the same height in both columns even when Excel reflows text.
function* summaryRows(entries: readonly { name: string; club?: string }[], widths: number[]) {
  let names: string[] = [];
  let clubs: string[] = [];
  let lines = 0;
  for (const { name, club } of entries) {
    const parts = name.split('\n');
    const teams = club?.split('\n') ?? [];
    const size = Math.max(parts.length, teams.length);
    const needed = Math.max(
      wrappedLines(name, widths[2]),
      club === undefined ? 0 : wrappedLines(club, widths[3]),
    );
    const isolate = club !== undefined && needed > 1;
    for (let i = 0; i < size; i++) {
      const label = parts[i] ?? '';
      const team = teams[i] ?? '';
      const height = Math.max(wrappedLines(label, widths[2]), wrappedLines(team, widths[3]));
      if (
        lines &&
        ((i === 0 && isolate) || rowHeight(lines + (i === 0 ? needed : height)) > maxRowHeight)
      ) {
        yield [names.join('\n'), clubs.join('\n')];
        names = [];
        clubs = [];
        lines = 0;
      }
      names.push(label);
      clubs.push(team);
      lines += height;
    }
    if (isolate) {
      yield [names.join('\n'), clubs.join('\n')];
      names = [];
      clubs = [];
      lines = 0;
    }
  }
  if (lines) yield [names.join('\n'), clubs.join('\n')];
}

/** Keep each registration aligned even when one of its labels wraps. */
function* alignedLabels(
  contexts: Extract<CompetitionReport, { form: 'BM5.2' }>['rows'][number]['contexts'],
) {
  let columns: string[][] = [[], [], []];
  for (const { name, club, category } of contexts) {
    if (!category) throw new Error('Missing historical category.');
    const parts = [name, club, category].map((label) => label.split('\n'));
    const lines = Math.max(...parts.map((values) => values.length));
    // Prefer a break between registrations. Only split a single oversized label
    // when it cannot fit even on a fresh physical row.
    for (let line = 0; line < lines; line++) {
      const needed = line === 0 ? lines : 1;
      if (columns[0].length && rowHeight(columns[0].length + needed) > maxRowHeight) {
        yield columns.map((values) => values.join('\n'));
        columns = [[], [], []];
      }
      parts.forEach((values, i) => columns[i].push(values[line] ?? ''));
    }
  }
  if (columns[0].length) yield columns.map((values) => values.join('\n'));
}

export async function writeWorkbook(report: CompetitionReport, output: Writable) {
  if (!report.exportable) throw new Error('Blocked report.');
  const book = new stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = book.addWorksheet(report.form);
  const summary = report.form === 'BM5.3';
  const table = report.form === 'BM5.1';
  const widths = summary
    ? [18, 22, 48, 48]
    : table
      ? [16, 48, 13, 13, 13, 13, 13, 13, 13, 21]
      : [16, 64, 64, 25, 25];
  if (report.form === 'BM5.2') {
    for (const row of report.rows)
      for (const context of row.contexts) {
        widths[1] = Math.min(255, Math.max(widths[1], labelWidth(context.name)));
        widths[2] = Math.min(255, Math.max(widths[2], labelWidth(context.club)));
      }
  } else if (report.form === 'BM5.3' && report.content) {
    for (const award of [report.content.topScorer, report.content.goldenGlove]) {
      for (const recipient of award.recipients) {
        for (const ctx of recipient.contexts) {
          widths[2] = Math.min(255, Math.max(widths[2], labelWidth(ctx.name)));
          widths[3] = Math.min(255, Math.max(widths[3], labelWidth(ctx.club)));
        }
      }
    }
  }
  sheet.columns = widths.map((width) => ({ width }));
  const mergedWidth = widths.reduce((a, b) => a + b);
  const noticeLines = (text: string) => Math.ceil(labelWidth(text) / mergedWidth);
  function makeRow(
    values: (string | number | null)[],
    style: 'title' | 'header' | 'notice' | 'data' = 'data',
    merge = false,
  ) {
    const row = sheet.addRow(
      values.map((value) => (typeof value === 'string' ? safeText(value) : value)),
    );
    if (merge) sheet.mergeCells(row.number, 1, row.number, widths.length);
    let lines = 1;
    const paired = !table && !summary && style === 'data' && values.length === 5;
    const fontSize = paired
      ? Math.min(
          11,
          ...[1, 2].map((i) => Math.floor((11 * widths[i]) / labelWidth(String(values[i])))),
        )
      : 11;
    row.eachCell((cell, col) => {
      const width = merge ? mergedWidth : widths[col - 1];
      const needed =
        style === 'notice'
          ? noticeLines(String(cell.value))
          : paired
            ? String(cell.value).split('\n').length
            : wrappedLines(String(cell.value), width);
      lines = Math.max(lines, needed);
      cell.alignment = { vertical: 'top', wrapText: true };
      if (paired) cell.font = { size: fontSize };
      if (style !== 'data')
        cell.font = {
          bold: true,
          size: style === 'title' ? 15 : 11,
          color: { argb: style === 'notice' ? 'FF942D00' : 'FF123B59' },
        };
    });
    row.height = style === 'title' ? 30 : rowHeight(lines);
    if (row.height > maxRowHeight || row.number > 1048576)
      throw new Error('Report exceeds worksheet limits.');
    return row;
  }
  function append(...args: Parameters<typeof makeRow>) {
    makeRow(...args).commit();
  }
  function appendSummaryRows(
    label: string | number,
    total: number | null,
    entries: readonly { name: string; club?: string }[],
    note?: string,
  ) {
    let first: number | undefined;
    let last: ReturnType<typeof makeRow> | undefined;
    for (const [names, clubs] of summaryRows(entries, widths)) {
      last = makeRow([first ? null : label, first ? null : total, names, note ?? clubs]);
      first ??= last.number;
    }
    if (first && last && first !== last.number) {
      for (const col of [1, 2]) sheet.mergeCells(first, col, last.number, col);
    }
    // Committing the last row flushes the entire merged range in ExcelJS.
    last?.commit();
  }
  if (report.form === 'BM5.3') {
    if (!report.date || !report.content) throw new Error('Missing summary snapshot content.');
    const content = report.content;
    append(['Tổng kết mùa giải'], 'title', true);
    append(['Mùa giải', report.season]);
    append(['Ngày lập báo cáo', report.date.split('-').reverse().join('/')]);
    append(['Danh hiệu đội bóng'], 'header', true);
    append(['Hạng mục', 'Số lượng', 'Câu lạc bộ', 'Ghi chú'], 'header');
    for (const slot of content.podium) {
      if (slot.clubs.length === 0) {
        append([slot.label, 0, slot.absenceLabel ?? 'Không có', 'Bỏ qua thứ hạng']);
      } else {
        appendSummaryRows(
          slot.label,
          slot.clubs.length,
          slot.clubs,
          slot.clubs.length > 1 ? 'Đồng hạng' : '',
        );
      }
    }
    append(['Đội xuống hạng'], 'header', true);
    append(['STT', 'Thứ hạng', 'Tên đội'], 'header');
    if (content.relegated.length === 0) {
      append([null, null, content.relegatedAbsence ?? 'Không có']);
    } else {
      for (const row of content.relegated) {
        append([row.no, row.rank, row.name]);
      }
    }
    const writeAward = (title: string, valueLabel: string, award: typeof content.topScorer) => {
      append([title], 'header', true);
      append(['STT', valueLabel, 'Tên cầu thủ', 'Câu lạc bộ'], 'header');
      if (award.value === null || award.recipients.length === 0) {
        append([null, null, award.absenceLabel ?? 'Không có', '']);
      } else {
        award.recipients.forEach((recipient, index) => {
          appendSummaryRows(index + 1, award.value, recipient.contexts);
        });
      }
    };
    writeAward('Vua phá lưới', 'Số bàn thắng', content.topScorer);
    writeAward('Găng tay vàng', 'Số trận giữ sạch lưới', content.goldenGlove);
    append(['Tổng số bàn thắng toàn giải', content.totalCompetitionGoals], 'header');
  } else {
    append([table ? 'Bảng xếp hạng' : 'Danh sách cầu thủ ghi bàn'], 'title', true);
    append(['Mùa giải', report.season]);
    append(['Ngày', report.date.split('-').reverse().join('/')]);
    if (report.form === 'BM5.1') {
      for (const notice of report.notices) {
        const positions = 'Chờ phân hạng · Vị trí ' + notice.first + '–' + notice.last;
        const outcomes = notice.stakes.map((s) => stakes[s]).join(', ');
        const describe = (names: string) => [positions, names, outcomes].join(' · ');
        // Keep each club intact and repeat the scope on every continuation row.
        let names = '';
        for (const team of notice.teams) {
          const next = names ? names + ', ' + team : team;
          if (names && rowHeight(noticeLines(describe(next))) > maxRowHeight) {
            append([describe(names)], 'notice', true);
            names = team;
          } else names = next;
        }
        append([describe(names)], 'notice', true);
      }
      append(standings, 'header');
      for (const r of report.rows) {
        const points = Number(r.points);
        if (!Number.isSafeInteger(points)) throw new Error('Inexact points.');
        append([
          r.rank,
          r.team,
          r.played,
          r.wins,
          r.draws,
          r.losses,
          r.goalsFor,
          r.goalsAgainst,
          r.goalDifference,
          points,
        ]);
      }
    } else {
      append(scorers, 'header');
      for (const row of report.rows) {
        let first: number | undefined;
        let last: ReturnType<typeof makeRow> | undefined;
        for (const labels of alignedLabels(row.contexts)) {
          last = makeRow([first ? null : row.no, ...labels, first ? null : row.total]);
          first ??= last.number;
        }
        if (!first || !last) throw new Error('Missing scoring registration.');
        if (first !== last.number) {
          for (const col of [1, 5]) sheet.mergeCells(first, col, last.number, col);
        }
        // ExcelJS flushes all preceding rows when committing the last row of a merge.
        last.commit();
      }
    }
  }
  sheet.commit();
  await book.commit();
}
