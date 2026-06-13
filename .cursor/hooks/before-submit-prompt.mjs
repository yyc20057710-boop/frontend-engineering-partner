function readStdin() {
  return new Promise((resolve) => {
    const chunks = [];
    process.stdin.on("data", (c) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.resume();
  });
}

const raw = await readStdin();
let prompt = "";
try {
  const input = JSON.parse(raw || "{}");
  prompt = typeof input.prompt === "string" ? input.prompt : "";
} catch {
  process.stdout.write(JSON.stringify({ continue: true }));
  process.exit(0);
}

const suspiciousKey = /sk-[a-zA-Z0-9]{20,}/;
if (suspiciousKey.test(prompt)) {
  process.stdout.write(
    JSON.stringify({
      continue: false,
      user_message:
        "检测到疑似 API Key（sk-…）。请从输入中删除密钥后再发送，避免密钥进入模型上下文或历史记录。",
    }),
  );
  process.exit(0);
}

process.stdout.write(JSON.stringify({ continue: true }));
process.exit(0);
