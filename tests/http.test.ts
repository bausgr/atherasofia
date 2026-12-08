import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { blankToUndefined, idParam, listQuery, pageInfo } from '../src/lib/http.js';

describe('listQuery', () => {
  it('applies defaults and drops an empty search', () => {
    expect(listQuery.parse({ search: '  ' })).toEqual({ search: undefined, page: 1, pageSize: 10 });
  });

  it('coerces query-string numbers and enforces bounds', () => {
    expect(listQuery.parse({ page: '3', pageSize: '25' })).toMatchObject({ page: 3, pageSize: 25 });
    expect(listQuery.safeParse({ pageSize: '1000' }).success).toBe(false);
    expect(listQuery.safeParse({ page: '0' }).success).toBe(false);
  });
});

describe('idParam', () => {
  it('accepts positive integers only', () => {
    expect(idParam.parse('7')).toBe(7);
    for (const bad of ['0', '-1', '1.5', 'abc']) expect(idParam.safeParse(bad).success).toBe(false);
  });
});

describe('blankToUndefined', () => {
  it('keeps blank form fields from becoming 0', () => {
    const price = z.preprocess(blankToUndefined, z.coerce.number());
    expect(price.safeParse('').success).toBe(false);
    expect(price.parse('19.99')).toBe(19.99);
    expect(price.parse('0')).toBe(0);
  });
});

describe('pageInfo', () => {
  it('computes page count, with at least one page', () => {
    expect(pageInfo(42, 2, 10)).toEqual({ total: 42, page: 2, pageSize: 10, pages: 5 });
    expect(pageInfo(0, 1, 10).pages).toBe(1);
  });
});
