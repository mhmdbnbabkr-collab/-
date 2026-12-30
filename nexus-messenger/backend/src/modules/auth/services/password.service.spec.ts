import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes passwords with versioned scrypt format and unique salts', async () => {
    const hashA = await service.hash('StrongPass#2026');
    const hashB = await service.hash('StrongPass#2026');

    expect(hashA).toMatch(/^scrypt\$16384\$8\$1\$.+\$.+$/);
    expect(hashA).not.toBe(hashB);
  });

  it('verifies matching password and rejects wrong password', async () => {
    const stored = await service.hash('NexusSecure!99');

    await expect(service.verify('NexusSecure!99', stored)).resolves.toBe(true);
    await expect(service.verify('WrongPassword', stored)).resolves.toBe(false);
    await expect(service.verify('NexusSecure!99', 'invalid-format')).resolves.toBe(false);
  });

  it('rejects passwords shorter than 8 characters', async () => {
    await expect(service.hash('short')).rejects.toThrow(/at least 8 characters/i);
  });
});
