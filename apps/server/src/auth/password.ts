import argon2 from 'argon2';
import type { AppConfig } from '../config.js';

export class PasswordHasher {
  private dummyHash: Promise<string> | undefined;

  constructor(private readonly options: AppConfig['argon2']) {}

  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id, ...this.options });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** True when a stored hash was made with weaker parameters than the current ones. */
  needsRehash(hash: string): boolean {
    try {
      return argon2.needsRehash(hash, this.options);
    } catch {
      return false;
    }
  }

  /**
   * Burns the same time as a real verification. Used when the account does not exist,
   * so response timing does not reveal which emails/usernames are registered.
   */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('kosgames-timing-equalizer');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
