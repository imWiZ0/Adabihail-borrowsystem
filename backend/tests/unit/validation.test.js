import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeEmail, normalizePhone } from '../../src/utils/contact.js';
import { cleanText, toContainsPattern, toLatinDigits } from '../../src/utils/text.js';
import { Validator } from '../../src/utils/validator.js';
import { detectImageType } from '../../src/services/storage.service.js';

describe('phone normalisation', () => {
  it('accepts Saudi mobile formats and normalises to E.164', () => {
    for (const input of ['0551234567', '551234567', '966551234567', '+966551234567', '00966551234567', '055 123 4567']) {
      assert.equal(normalizePhone(input), '+966551234567', input);
    }
  });

  it('accepts Arabic-Indic digits', () => {
    assert.equal(normalizePhone('٠٥٥١٢٣٤٥٦٧'), '+966551234567');
  });

  it('rejects invalid numbers', () => {
    for (const input of ['0112345678', '05512345', '+966112345678', 'abc', '12345', '']) {
      assert.equal(normalizePhone(input), null, input);
    }
  });

  it('accepts international numbers with a + prefix', () => {
    assert.equal(normalizePhone('+44 7700 900123'), '+447700900123');
  });
});

describe('email normalisation', () => {
  it('lower-cases valid addresses', () => {
    assert.equal(normalizeEmail('  Sara.Ali@Example.COM '), 'sara.ali@example.com');
  });

  it('rejects invalid addresses', () => {
    for (const input of ['sara', 'sara@', '@example.com', 'sara@example', 'sa..ra@example.com', 'a b@example.com']) {
      assert.equal(normalizeEmail(input), null, input);
    }
  });
});

describe('text helpers', () => {
  it('cleans whitespace and control characters', () => {
    assert.equal(cleanText('  محمد\u0000   أحمد \n '), 'محمد أحمد');
    assert.equal(cleanText('سطر1\r\n\r\n\r\nسطر2', { multiline: true }), 'سطر1\n\nسطر2');
  });

  it('converts digits and escapes LIKE wildcards', () => {
    assert.equal(toLatinDigits('٢٠٢٦'), '2026');
    assert.equal(toContainsPattern('50%_off\\'), '%50\\%\\_off\\\\%');
  });
});

describe('Validator', () => {
  it('collects field errors and returns clean values', () => {
    const v = new Validator({ fullName: '  سارة  ', phone: '0551234567', email: 'bad', startDate: '2026-02-30' });
    assert.equal(v.string('fullName', { required: true, min: 3 }), 'سارة');
    assert.equal(v.phone('phone', { required: true }), '+966551234567');
    v.email('email', { required: true });
    v.date('startDate', { required: true });
    v.id('bookId', { required: true });
    assert.deepEqual(Object.keys(v.errors).sort(), ['bookId', 'email', 'startDate']);
    assert.throws(() => v.assert(), (error) => error.status === 422 && Boolean(error.details.email));
  });
});

describe('image signature detection', () => {
  it('detects real images by magic bytes', () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(12)]);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);
    assert.equal(detectImageType(png).mime, 'image/png');
    assert.equal(detectImageType(jpg).mime, 'image/jpeg');
    assert.equal(detectImageType(webp).mime, 'image/webp');
  });

  it('rejects disguised files', () => {
    assert.equal(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
    assert.equal(detectImageType(Buffer.from('GIF89a......')), null);
  });
});
