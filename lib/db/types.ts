export type MemoryMode = "off" | "merge" | "strict";

export type UserSettings = {
  baseUrl: string;
  apiKey: string;
  model: string;
  memoryMode: MemoryMode;
  modelPricing?: ModelPricing | null;
};

export type ModelPricing = {
  promptPer1M: number;
  completionPer1M: number;
  currency: string;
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

export type RequestMode = "streaming" | "non_streaming";
export type TokenSource = "provider_actual" | "local_estimate" | "not_available";

export type UsageEvent = {
  eventId: string;
  turnId: string;
  deviceId: string;
  model: string;
  requestMode: RequestMode;
  isStreaming: boolean;
  path: "chat_llm" | "chat_quick_intent";
  timestamp: string;
  latencyMs: number | null;
  ttftMs: number | null;
  tpotMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  tokenSource: TokenSource;
  tokenizer: string | null;
  estimatedCost: number | null;
  currency: string | null;
  userMessage: string;
  assistantMessage: string;
  profileUpdate: {
    executed: boolean;
    ok: boolean;
    modeApplied?: MemoryMode;
    mergedKeys: string[];
    rejectedKeys: string[];
    warning?: string;
  };
  contextCompression?: {
    preflightPromptTokens: number | null;
    preflightTokenizer: string | null;
    promptTokenBudget: number | null;
    completionTokenReserve: number | null;
    activated: boolean;
    strategy?: "single_pass" | "chunk_merge";
    retryCount: number;
    chunkCount: number;
  };
};
