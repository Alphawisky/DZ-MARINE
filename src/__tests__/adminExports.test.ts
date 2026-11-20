import { describe, expect, it } from 'vitest';
import { adminRowsToCsv } from '@/lib/adminExports';

describe('adminRowsToCsv', () => {
  it('escapes commas, quotes and newlines', () => {
    const csv = adminRowsToCsv([{ title: 'a,b', note: 'say "hi"' }]);
    expect(csv).toBe('title,note\r\n"a,b","say ""hi"""');
  });

  it('neutralizes spreadsheet formula injection for leading =, +, - and @', () => {
    const csv = adminRowsToCsv([
      { title: '=1+1' },
      { title: '+1+1' },
      { title: '-1+1' },
      { title: '@SUM(A1:A2)' },
    ]);
    const lines = csv.split('\r\n');
    expect(lines[1]).toBe("'=1+1");
    expect(lines[2]).toBe("'+1+1");
    expect(lines[3]).toBe("'-1+1");
    expect(lines[4]).toBe("'@SUM(A1:A2)");
  });

  it('neutralizes formulas hidden after a tab character', () => {
    const csv = adminRowsToCsv([{ title: '\t=1+1' }]);
    expect(csv.split('\r\n')[1]).toBe("'\t=1+1");
  });

  it('leaves safe values untouched', () => {
    expect(adminRowsToCsv([{ title: 'قارب صيد' }])).toBe('title\r\nقارب صيد');
  });

  it('returns an empty string for no rows', () => {
    expect(adminRowsToCsv([])).toBe('');
  });
});
