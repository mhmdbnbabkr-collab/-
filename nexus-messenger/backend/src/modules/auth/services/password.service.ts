import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(scryptCallback);

/**
 * Password hashing service using Node.js built-in scrypt (no native C++ addons)
 * and constant-time comparison to prevent timing side-channel attacks.
 *
 * Stored format: `scrypt$<N>$<r>$<p>$<saltBase64>$<hashBase64>`
 */
@Injectable()
export class PasswordService {
  private readonly keyLength = 64;
  private readonly saltBytes = 16;
  private readonly costN = 16384;
  private readonly blockSizeR = 8;
  private readonly parallelizationP = 1;

  async hash(plainPassword: string): Promise<string> {
    if (!plainPassword || plainPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long');
    }
    const salt = randomBytes(this.saltBytes);
    const derived = (await scrypt(plainPassword, salt, this.keyLength, {
      N: this.costN,
      r: this.blockSizeR,
      p: this.parallelizationP,
    })) as Buffer;

    return [
      'scrypt',
      this.costN,
      this.blockSizeR,
      this.parallelizationP,
      salt.toString('base64'),
      derived.toString('base64'),
    ].join('$');
  }

  async verify(plainPassword: string, storedHash: string): Promise<boolean> {
    if (!plainPassword || !storedHash) {
      return false;
    }

    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return false;
    }

    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) {
      return false;
    }

    const salt = Buffer.from(parts[4], 'base64');
    const expectedHash = Buffer.from(parts[5], 'base64');
    if (salt.length === 0 || expectedHash.length === 0) {
      return false;
    }

    const derived = (await scrypt(plainPassword, salt, expectedHash.length, {
      N: n,
      r,
      p,
    })) as Buffer;

    if (derived.length !== expectedHash.length) {
      return false;
    }
    return timingSafeEqual(derived, expectedHash);
  }
}
