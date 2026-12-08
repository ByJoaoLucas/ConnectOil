import { formatPhoneNumber } from './formatPhoneNumber';

describe('formatPhoneNumber', () => {
  it('formats a 10-digit landline number', () => {
    expect(formatPhoneNumber('1198765432')).toBe('(11) 9876-5432');
  });

  it('formats an 11-digit mobile number', () => {
    expect(formatPhoneNumber('11987654321')).toBe('(11) 98765-4321');
  });

  it('removes non-digits and limits the number to 11 digits', () => {
    expect(formatPhoneNumber('(11) 98765-432199')).toBe('(11) 98765-4321');
  });
});
