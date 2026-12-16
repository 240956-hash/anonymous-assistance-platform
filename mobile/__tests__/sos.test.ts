import { expect, test } from '@jest/globals';

import { smsUrl, telUrl } from '../lib/sos';

test('a call link holds only the number', () => {
  expect(telUrl('102')).toBe('tel:102');
  expect(telUrl('112')).toBe('tel:112');
});

test('an SMS link holds the number and the encoded text', () => {
  expect(smsUrl('+77010000000', 'Нужна помощь')).toBe(
    'sms:+77010000000?body=%D0%9D%D1%83%D0%B6%D0%BD%D0%B0%20%D0%BF%D0%BE%D0%BC%D0%BE%D1%89%D1%8C',
  );
});

test('characters with a meaning in links do not cut the text', () => {
  const text = 'Где я? Дом 5 & подъезд #2,\n100% + срочно = да';
  const url = smsUrl('87010000000', text);
  const [address, body, ...rest] = url.split('?body=');
  expect(address).toBe('sms:87010000000');
  expect(rest).toEqual([]);
  expect(body).not.toMatch(/[?&#\n+= ]/);
  expect(decodeURIComponent(body)).toBe(text);
});
