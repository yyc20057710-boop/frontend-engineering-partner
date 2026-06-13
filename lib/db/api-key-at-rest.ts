import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const PREFIX = "enc:v1:";

function deriveKey(): Buffer | null {
  const secret = process.env.STORE_ENCRYPTION_KEY?.trim();
  if (!secret) return null;
  return createHash("sha256").update(secret, "utf8").digest();
}

/** 是否已配置落盘加密主密钥（配置了才会写密文） */
export function isApiKeyAtRestEncryptionEnabled(): boolean {
  return deriveKey() !== null;
}

/** 磁盘上的字符串是否为密文格式（读入、解密前） */
export function isEncryptedApiKeyBlob(stored: string): boolean {
  return Boolean(stored?.startsWith(PREFIX));
}

/**
 * 写入 store.json 前：若配置了 STORE_ENCRYPTION_KEY，则将明文 apiKey 加密。
 * 未配置时保持明文，兼容旧数据与本地调试。
 */
export function encryptApiKeyForStore(plain: string): string {
  const key = deriveKey();
  if (!key || !plain) return plain;
  if (plain.startsWith(PREFIX)) return plain;

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = Buffer.concat([iv, tag, enc]).toString("base64url");
  return PREFIX + payload;
}

/**
 * 从磁盘读出后：若为 enc:v1: 前缀则解密；否则视为历史明文。
 */
export function decryptApiKeyFromStore(stored: string): string {
  if (!stored || !stored.startsWith(PREFIX)) return stored;

  const key = deriveKey();
  if (!key) {
    throw new Error(
      "store.json 中的 API Key 已加密，但未设置环境变量 STORE_ENCRYPTION_KEY，无法解密。",
    );
  }

  const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
  if (raw.length < 12 + 16) {
    throw new Error("已加密的 API Key 格式无效。");
  }

  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      "utf8",
    );
  } catch {
    throw new Error(
      "API Key 解密失败：STORE_ENCRYPTION_KEY 是否与加密时不一致？",
    );
  }
}
