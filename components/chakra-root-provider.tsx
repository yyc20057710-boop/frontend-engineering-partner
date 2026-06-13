"use client";

import { ChakraProvider, createSystem, defaultConfig } from "@chakra-ui/react";
import type { ReactNode } from "react";

/**
 * 关闭 Chakra 默认 preflight，避免其 `@layer reset` 与 Tailwind 4 工具类层叠冲突
 *（表现为间距、背景、圆角等「样式全丢」）。
 */
const system = createSystem(defaultConfig, {
  preflight: false,
});

export function ChakraRootProvider({ children }: { children: ReactNode }) {
  return <ChakraProvider value={system}>{children}</ChakraProvider>;
}
