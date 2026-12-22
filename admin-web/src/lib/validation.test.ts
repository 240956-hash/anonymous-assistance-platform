import { describe, expect, it } from 'vitest';

import {
  checkGuide,
  checkNewPassword,
  checkResource,
  checkSafePoint,
  checkSpecialist,
  promptError,
  type GuideForm,
  type ResourceForm,
  type SafePointForm,
} from './validation';

const NOW = new Date(2026, 11, 22, 12);

describe('checkSpecialist', () => {
  it('cleans and accepts a valid form', () => {
    expect(checkSpecialist({ email: ' New@Example.COM ', displayName: '  Анна   Ли ', role: 'psychologist' })).toEqual({
      ok: true,
      value: { email: 'new@example.com', displayName: 'Анна Ли', role: 'psychologist' },
    });
  });

  it('names each wrong field', () => {
    const result = checkSpecialist({ email: 'no-at-sign', displayName: '   ', role: '' });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(['displayName', 'email', 'role']);
  });

  it('limits the name to 100 characters, as the service does', () => {
    expect(checkSpecialist({ email: 'a@b.kz', displayName: 'я'.repeat(100), role: 'lawyer' }).ok).toBe(true);
    expect(checkSpecialist({ email: 'a@b.kz', displayName: 'я'.repeat(101), role: 'lawyer' }).ok).toBe(false);
  });
});

describe('promptError', () => {
  it('rejects an empty prompt and one over 20000 characters', () => {
    expect(promptError('  \n ')).not.toBeNull();
    expect(promptError('x'.repeat(20001))).not.toBeNull();
    expect(promptError('x'.repeat(20000))).toBeNull();
  });
});

describe('checkNewPassword', () => {
  const good = { current: 'Temp-Password-1', next: 'my-new-password-42', repeat: 'my-new-password-42' };

  it('accepts a long enough new password that is repeated', () => {
    expect(checkNewPassword(good)).toEqual({});
  });

  it('rejects a short one, the same one and a wrong repeat', () => {
    expect(checkNewPassword({ ...good, next: 'short', repeat: 'short' })).toHaveProperty('next');
    expect(checkNewPassword({ ...good, next: good.current, repeat: good.current })).toHaveProperty('next');
    expect(checkNewPassword({ ...good, repeat: 'другой-пароль-42' })).toHaveProperty('repeat');
    expect(checkNewPassword({ ...good, current: '' })).toHaveProperty('current');
  });
});

describe('checkSafePoint', () => {
  const form: SafePointForm = {
    type: 'crisis_centre',
    name: ' Кризисный центр ',
    hiddenAddress: false,
    address: 'Астана, ул. Примерная, 1',
    lat: '51,1282',
    lng: '71.4304',
    phone: '+7 700 000 00 00',
    hours: 'Круглосуточно',
    source: 'Сайт центра',
    verifiedAt: '2026-12-01',
  };

  it('accepts a valid point and reads a comma as the decimal point', () => {
    const result = checkSafePoint(form, NOW);
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({ name: 'Кризисный центр', lat: 51.1282, lng: 71.4304 }),
    });
  });

  it('stores no address and no coordinates for a confidential address', () => {
    const result = checkSafePoint({ ...form, hiddenAddress: true, address: '', lat: '', lng: '' }, NOW);
    expect(result.ok && result.value).toMatchObject({ address: null, lat: null, lng: null });
  });

  it('needs both coordinates or none, within range', () => {
    expect(checkSafePoint({ ...form, lng: '' }, NOW)).toMatchObject({ ok: false, errors: { lng: expect.any(String) } });
    expect(checkSafePoint({ ...form, lat: '91' }, NOW)).toMatchObject({ ok: false, errors: { lat: expect.any(String) } });
    expect(checkSafePoint({ ...form, lat: '', lng: '' }, NOW).ok).toBe(true);
  });

  it('follows the length limits of the table', () => {
    expect(checkSafePoint({ ...form, name: 'x'.repeat(201) }, NOW).ok).toBe(false);
    expect(checkSafePoint({ ...form, phone: '12' }, NOW).ok).toBe(false);
    expect(checkSafePoint({ ...form, address: 'x'.repeat(301) }, NOW).ok).toBe(false);
    expect(checkSafePoint({ ...form, source: '' }, NOW).ok).toBe(false);
  });

  it('needs a real date of the check that is not in the future', () => {
    expect(checkSafePoint({ ...form, verifiedAt: '2026-02-30' }, NOW).ok).toBe(false);
    expect(checkSafePoint({ ...form, verifiedAt: '2026-12-23' }, NOW).ok).toBe(false);
    expect(checkSafePoint({ ...form, verifiedAt: '2026-12-22' }, NOW).ok).toBe(true);
  });
});

describe('checkGuide', () => {
  const form: GuideForm = {
    situation: 'locked_in',
    language: 'ru',
    steps: ['Шаг один', ' Шаг два ', 'Шаг три'],
    source: 'Кризисный центр',
  };

  it('accepts 3 to 7 non-empty steps and trims them', () => {
    expect(checkGuide(form)).toMatchObject({ ok: true, value: { steps: ['Шаг один', 'Шаг два', 'Шаг три'] } });
    expect(checkGuide({ ...form, steps: Array(7).fill('шаг') }).ok).toBe(true);
  });

  it('rejects fewer than 3 or more than 7 steps', () => {
    expect(checkGuide({ ...form, steps: ['a', 'b'] })).toMatchObject({ ok: false, errors: { steps: expect.any(String) } });
    expect(checkGuide({ ...form, steps: Array(8).fill('шаг') }).ok).toBe(false);
  });

  it('points at an empty step', () => {
    const result = checkGuide({ ...form, steps: ['a', '   ', 'c'] });
    expect(result.ok).toBe(false);
    expect(result.stepErrors).toEqual([null, expect.any(String), null]);
  });

  it('needs a source', () => {
    expect(checkGuide({ ...form, source: '  ' })).toMatchObject({ ok: false, errors: { source: expect.any(String) } });
    expect(checkGuide({ ...form, source: 'x'.repeat(301) }).ok).toBe(false);
  });
});

describe('checkResource', () => {
  const form: ResourceForm = {
    type: 'article',
    title: 'Статья',
    description: 'Описание статьи',
    url: 'https://example.org/article',
    language: 'kk',
  };

  it('accepts a valid resource', () => {
    expect(checkResource(form).ok).toBe(true);
    expect(checkResource({ ...form, url: 'http://example.org/a' }).ok).toBe(true);
  });

  it('needs an http(s) link of at most 500 characters', () => {
    for (const url of ['', 'example.org', 'ftp://example.org/file', 'javascript:alert(1)', 'https://', 'https://localhost']) {
      expect(checkResource({ ...form, url })).toMatchObject({ ok: false, errors: { url: expect.any(String) } });
    }
    expect(checkResource({ ...form, url: `https://example.org/${'a'.repeat(481)}` }).ok).toBe(false);
  });

  it('follows the length limits of the table', () => {
    expect(checkResource({ ...form, title: 'x'.repeat(201) }).ok).toBe(false);
    expect(checkResource({ ...form, description: 'x'.repeat(1001) }).ok).toBe(false);
    expect(checkResource({ ...form, description: '' }).ok).toBe(false);
    expect(checkResource({ ...form, type: '' }).ok).toBe(false);
  });
});
