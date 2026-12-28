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

/** Keep each registration aligned even when one of its labels wraps. */
function alignedLabels(
  contexts: Extract<CompetitionReport, { form: 'BM5.2' }>['rows'][number]['contexts'],
) {
  const columns: string[][] = [[], [], []];
  for (const { name, club, category } of contexts) {
    if (!category) throw new Error('Missing historical category.');
    const labels = [name, club, category];
    const lines = Math.max(...labels.map((label) => label.split('\n').length));
    labels.forEach((label, i) =>
      columns[i].push(label + '\n'.repeat(lines - label.split('\n').length)),
    );
  }
  return columns.map((values) => values.join('\n'));
}

export async function writeWorkbook(report: CompetitionReport, output: Writable) {
  if (!report.exportable) throw new Error('Blocked report.');
  const book = new stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = book.addWorksheet(report.form);
  const table = report.form === 'BM5.1';
  const widths = table ? [16, 48, 13, 13, 13, 13, 13, 13, 13, 21] : [16, 64, 64, 25, 25];
  if (report.form === 'BM5.2') {
    for (const row of report.rows)
      for (const context of row.contexts) {
        widths[1] = Math.min(255, Math.max(widths[1], labelWidth(context.name)));
        widths[2] = Math.min(255, Math.max(widths[2], labelWidth(context.club)));
      }
  }
  sheet.columns = widths.map((width) => ({ width }));
  const mergedWidth = widths.reduce((a, b) => a + b);
  const noticeLines = (text: string) => Math.ceil(labelWidth(text) / mergedWidth);
  function append(
    values: (string | number)[],
    style: 'title' | 'header' | 'notice' | 'data' = 'data',
    merge = false,
  ) {
    const row = sheet.addRow(
      values.map((value) => (typeof value === 'string' ? safeText(value) : value)),
    );
    if (merge) sheet.mergeCells(row.number, 1, row.number, widths.length);
    let lines = 1;
    const paired = !table && style === 'data' && values.length === 5;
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
            : String(cell.value)
                .split('\n')
                .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / (width * 0.7))), 0);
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
    row.commit();
  }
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
    for (const row of report.rows) append([row.no, ...alignedLabels(row.contexts), row.total]);
  }
  sheet.commit();
  await book.commit();
}
