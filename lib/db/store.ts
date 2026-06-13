import fs from "fs";
import path from "path";
import {
  decryptApiKeyFromStore,
  encryptApiKeyForStore,
  isApiKeyAtRestEncryptionEnabled,
  isEncryptedApiKeyBlob,
} from "@/lib/db/api-key-at-rest";
import type {
  DeviceRecord,
  ModelPricing,
  ProfileDoc,
  StoredMessage,
  UserSettings,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");

type StoreFile = Record<string, DeviceRecord>;

function normalizeStoreAfterRead(store: StoreFile): StoreFile {
  for (const rec of Object.values(store)) {
    if (rec?.settings && typeof rec.settings.apiKey === "string") {
      rec.settings.apiKey = decryptApiKeyFromStore(rec.settings.apiKey);
    }
  }
  return store;
}

function serializeStoreForWrite(store: StoreFile): StoreFile {
  const cloned = JSON.parse(JSON.stringify(store)) as StoreFile;
  for (const rec of Object.values(cloned)) {
    if (rec?.settings && typeof rec.settings.apiKey === "string") {
      rec.settings.apiKey = encryptApiKeyForStore(rec.settings.apiKey);
    }
  }
  return cloned;
}

const DEFAULT_SETTINGS: UserSettings = {
  baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  apiKey: process.env.OPENAI_API_KEY ?? "",
  model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  memoryMode: "merge",
  modelPricing: null,
};

function readStoreSync(): StoreFile {
  if (!fs.existsSync(STORE_FILE)) return {};
  let raw: string;
  try {
    raw = fs.readFileSync(STORE_FILE, "utf-8");
  } catch {
    return {};
  }
  let parsed: StoreFile;
  try {
    parsed = JSON.parse(raw) as StoreFile;
  } catch {
    return {};
  }

  const shouldRewriteEncrypted =
    isApiKeyAtRestEncryptionEnabled() &&
    Object.values(parsed).some((rec) => {
      const k = rec?.settings?.apiKey;
      return (
        typeof k === "string" &&
        k.trim() !== "" &&
        !isEncryptedApiKeyBlob(k)
      );
    });

  normalizeStoreAfterRead(parsed);

  if (shouldRewriteEncrypted) {
    writeStoreSync(parsed);
  }

  return parsed;
}

function writeStoreSync(store: StoreFile) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const out = serializeStoreForWrite(store);
  fs.writeFileSync(STORE_FILE, JSON.stringify(out, null, 2), "utf-8");
}

function emptyDevice(): DeviceRecord {
  return {
    createdAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    profile: {},
    messages: [],
  };
}

export function assertValidDeviceId(deviceId: string): string {
  const trimmed = deviceId?.trim();
  if (!trimmed || !/^[a-zA-Z0-9-]{8,128}$/.test(trimmed)) {
    throw new Error("Invalid device id");
  }
  return trimmed;
}

export function getDevice(deviceId: string): DeviceRecord {
  const id = assertValidDeviceId(deviceId);
  const store = readStoreSync();
  if (!store[id]) {
    store[id] = emptyDevice();
    writeStoreSync(store);
  }
  const rec = store[id];
  rec.settings = { ...DEFAULT_SETTINGS, ...rec.settings };
  if (!rec.settings.apiKey && DEFAULT_SETTINGS.apiKey) {
    rec.settings.apiKey = DEFAULT_SETTINGS.apiKey;
  }
  return rec;
}

export function updateDevice(
  deviceId: string,
  fn: (rec: DeviceRecord) => void,
): DeviceRecord {
  const id = assertValidDeviceId(deviceId);
  const store = readStoreSync();
  if (!store[id]) store[id] = emptyDevice();
  fn(store[id]);
  writeStoreSync(store);
  return store[id];
}

export function getSettings(deviceId: string): UserSettings {
  return { ...getDevice(deviceId).settings };
}

export function saveSettings(deviceId: string, partial: Partial<UserSettings>) {
  return updateDevice(deviceId, (rec) => {
    rec.settings = {
      ...rec.settings,
      ...partial,
      baseUrl: partial.baseUrl?.trim() || rec.settings.baseUrl,
      model: partial.model?.trim() || rec.settings.model,
      apiKey:
        partial.apiKey !== undefined ? partial.apiKey : rec.settings.apiKey,
      memoryMode: partial.memoryMode ?? rec.settings.memoryMode,
      modelPricing:
        partial.modelPricing === undefined
          ? rec.settings.modelPricing
          : sanitizeModelPricing(partial.modelPricing),
    };
  });
}

function sanitizeModelPricing(value: ModelPricing | null | undefined): ModelPricing | null {
  if (!value) return null;
  const promptPer1M = Number(value.promptPer1M);
  const completionPer1M = Number(value.completionPer1M);
  if (!Number.isFinite(promptPer1M) || !Number.isFinite(completionPer1M)) {
    return null;
  }
  return {
    promptPer1M: Math.max(0, promptPer1M),
    completionPer1M: Math.max(0, completionPer1M),
    currency: (value.currency || "USD").trim() || "USD",
  };
}

export function getProfile(deviceId: string): ProfileDoc {
  return { ...getDevice(deviceId).profile };
}

export function saveProfile(deviceId: string, profile: ProfileDoc) {
  return updateDevice(deviceId, (rec) => {
    rec.profile = profile;
  });
}

export function getMessages(deviceId: string): StoredMessage[] {
  return [...getDevice(deviceId).messages];
}

export function appendMessages(deviceId: string, items: StoredMessage[]) {
  if (items.length === 0) return;
  updateDevice(deviceId, (rec) => {
    rec.messages.push(...items);
  });
}

export function replaceMessages(deviceId: string, messages: StoredMessage[]) {
  updateDevice(deviceId, (rec) => {
    rec.messages = messages;
  });
}
