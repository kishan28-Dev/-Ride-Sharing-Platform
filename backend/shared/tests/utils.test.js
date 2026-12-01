const { nameSimilarity, maskLongNumbers, maskPhone, detectFileType } = require('..');

describe('nameSimilarity (fuzzy name match)', () => {
  test.each([
    ['Rahul Sharma', 'RAHUL SHARMA', 1],
    ['Rahul Sharma', 'Mr. Rahul Sharma', 1], // titles ignored
    ['Rahul Sharma', 'Sharma Rahul', 1], // word order ignored
  ])('%s vs %s = %d', (a, b, expected) => {
    expect(nameSimilarity(a, b)).toBe(expected);
  });

  test('small OCR mistakes still pass the 0.8 threshold', () => {
    expect(nameSimilarity('Rahul Kumar Sharma', 'RAHUL KUMAR SHARNA')).toBeGreaterThanOrEqual(0.8);
  });

  test('different people fail the 0.8 threshold', () => {
    expect(nameSimilarity('Rahul Sharma', 'Priya Verma')).toBeLessThan(0.8);
  });

  test('empty names score 0', () => {
    expect(nameSimilarity('', 'Rahul')).toBe(0);
  });
});

describe('masking', () => {
  test('Aadhaar-like numbers keep only the last 4 digits', () => {
    expect(maskLongNumbers('Aadhaar: 2345 6789 0123 DOB 01/01/2000')).toBe('Aadhaar: XXXXXXXX0123 DOB 01/01/2000');
  });
  test('short numbers (dates, PIN codes) are left alone', () => {
    expect(maskLongNumbers('PIN 400001, born 1999')).toBe('PIN 400001, born 1999');
  });
  test('phone masking', () => {
    expect(maskPhone('+919876543210')).toBe('+91XXXXXX3210');
  });
});

describe('detectFileType (magic bytes)', () => {
  test('recognises jpg, png, pdf and rejects text', () => {
    const pad = Buffer.alloc(16);
    expect(detectFileType(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad]))).toBe('jpg');
    expect(detectFileType(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad]))).toBe('png');
    expect(detectFileType(Buffer.concat([Buffer.from('%PDF-1.7'), pad]))).toBe('pdf');
    expect(detectFileType(Buffer.from('hello world, not a file'))).toBeNull();
  });
});
