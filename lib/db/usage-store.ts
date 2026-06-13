import fs from "fs";
import path from "path";
import { assertValidDeviceId } from "@/lib/db/store";
import type { UsageEvent } from "@/lib/db/types";

const DATA_DIR = path.join(process.cwd(), "data");
const USAGE_FILE = path.join(DATA_DIR, "usage.json");

type UsageStoreFile = {
  events: UsageEvent[];
};

function readUsageSync(): UsageStoreFile {
  if (!fs.existsSync(USAGE_FILE)) {
    return { events: [] };
  }
  try {
    const raw = fs.readFileSync(USAGE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<UsageStoreFile>;
    if (!parsed || !Array.isArray(parsed.events)) {
      return { events: [] };
    }
    return { events: parsed.events };
  } catch {
    return { events: [] };
  }
}

function writeUsageSync(store: UsageStoreFile) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(USAGE_FILE, JSON.stringify(store, null, 2), "utf-8");
}

export function appendUsageEvent(event: UsageEvent) {
  const deviceId = assertValidDeviceId(event.deviceId);
  const store = readUsageSync();
  store.events.push({ ...event, deviceId });
  writeUsageSync(store);
}

export function getUsageEvents(deviceId: string): UsageEvent[] {
  const id = assertValidDeviceId(deviceId);
  const store = readUsageSync();
  return store.events.filter((event) => event.deviceId === id);
}
