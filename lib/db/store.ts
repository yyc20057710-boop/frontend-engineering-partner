import fs from "fs";
import path from "path";
import type {
  DeviceRecord,
  ProfileDoc,
  StoredMessage,
  UserSettings,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");

type StoreFile = Record<string, DeviceRecord>;

const DEFAULT_SETTINGS: UserSettings = {
  baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  apiKey: process.env.OPENAI_API_KEY ?? "",
  model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  memoryMode: "merge",
};

function readStoreSync(): StoreFile {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const raw = fs.readFileSync(STORE_FILE, "utf-8");
    return JSON.parse(raw) as StoreFile;
  } catch {
    return {};
  }
}

function writeStoreSync(store: StoreFile) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf-8");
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
    };
  });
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
