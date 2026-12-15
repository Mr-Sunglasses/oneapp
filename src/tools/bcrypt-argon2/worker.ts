/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { argon2d, argon2i, argon2id, argon2Verify, bcrypt, bcryptVerify } from 'hash-wasm';
import {
  clampBcryptCost,
  generateSalt,
  normalizeArgon2Options,
  utf8ByteLength,
  validatePassword,
  validateVerifyRequest,
  type PasswordHashRequest,
  type PasswordVerifyRequest,
  type PasswordWorkerApi,
} from './logic';

const SALT_LENGTH = 16;

const api: PasswordWorkerApi = {
  async hash({ algorithm, password, bcryptCost, argon2 }: PasswordHashRequest) {
    const validation = validatePassword(password, algorithm);
    if (!validation.ok) throw new Error(validation.error);

    if (algorithm === 'bcrypt') {
      return bcrypt({
        password,
        salt: generateSalt(SALT_LENGTH),
        costFactor: clampBcryptCost(bcryptCost),
        outputType: 'encoded',
      });
    }

    const options = normalizeArgon2Options(argon2);
    const create = algorithm === 'argon2i' ? argon2i : algorithm === 'argon2d' ? argon2d : argon2id;
    return create({
      password,
      salt: generateSalt(SALT_LENGTH),
      iterations: options.iterations,
      parallelism: options.parallelism,
      memorySize: options.memoryKiB,
      hashLength: options.hashLength,
      outputType: 'encoded',
    });
  },

  async verify({ password, hash }: PasswordVerifyRequest) {
    if (password.length === 0) return false;
    const validation = validateVerifyRequest(password, hash);
    if (!validation.ok) throw new Error(validation.error);
    const info = validation.info;

    if (info.kind === 'bcrypt') {
      if (utf8ByteLength(password) > 72) return false;
      return bcryptVerify({ password, hash: hash.trim() });
    }

    return argon2Verify({ password, hash: hash.trim() });
  },
};

Comlink.expose(api);
