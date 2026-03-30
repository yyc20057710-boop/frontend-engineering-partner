export type MemoryMode = "off" | "merge" | "strict";

export type UserSettings = {
  baseUrl: string;
  apiKey: string;
  model: string;
  memoryMode: MemoryMode;
};

export type ProfileDoc = {
  stack?: string;
  packageManager?: string;
  buildTool?: string;
  lint?: string;
  ci?: string;
  goals?: string;
  pendingTopics?: string[];
  notes?: string;
};

export type StoredMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
};

export type DeviceRecord = {
  createdAt: string;
  settings: UserSettings;
  profile: ProfileDoc;
  messages: StoredMessage[];
};
