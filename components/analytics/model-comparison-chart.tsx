"use client";

import { useEffect, useRef } from "react";

type ModelSummary = {
  model: string;
  requestMode: "streaming" | "non_streaming";
  avgTtftMs: number | null;
  avgTpotMs: number | null;
  avgLatencyMs: number | null;
};

export function ModelComparisonChart({ data }: { data: ModelSummary[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let disposed = false;
    let chart:
      | {
          dispose: () => void;
          setOption: (option: object) => void;
          resize: () => void;
        }
      | null = null;
    let removeResize: (() => void) | null = null;
    async function render() {
      if (!containerRef.current) return;
      const echarts = await import("echarts");
      if (disposed || !containerRef.current) return;
      chart = echarts.init(containerRef.current);
      const labels = data.map((item) =>
        item.requestMode === "streaming"
          ? `${item.model}（流式）`
          : `${item.model}（非流式）`,
      );
      chart.setOption({
        tooltip: { trigger: "axis" },
        legend: { data: ["平均TTFT", "平均TPOT", "平均总耗时"] },
        xAxis: { type: "category", data: labels },
        yAxis: { type: "value", name: "毫秒(ms)" },
        series: [
          {
            name: "平均TTFT",
            type: "bar",
            data: data.map((item) => item.avgTtftMs),
          },
          {
            name: "平均TPOT",
            type: "bar",
            data: data.map((item) => item.avgTpotMs),
          },
          {
            name: "平均总耗时",
            type: "bar",
            data: data.map((item) => item.avgLatencyMs),
          },
        ],
      });
      const onResize = () => chart?.resize();
      window.addEventListener("resize", onResize);
      removeResize = () => window.removeEventListener("resize", onResize);
    }
    void render();
    return () => {
      disposed = true;
      removeResize?.();
      chart?.dispose();
    };
  }, [data]);

  return <div ref={containerRef} className="h-80 w-full" />;
}
