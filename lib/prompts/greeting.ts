import type { ProfileDoc } from "@/lib/db/types";

export function greetingUserPrompt(profile: ProfileDoc): string {
  const hasMemory = Object.keys(profile).some(
    (k) =>
      profile[k as keyof ProfileDoc] !== undefined &&
      profile[k as keyof ProfileDoc] !== "" &&
      !(Array.isArray(profile[k as keyof ProfileDoc]) &&
        (profile[k as keyof ProfileDoc] as unknown[]).length === 0),
  );
  if (!hasMemory) {
    return `用户刚打开应用，还没有结构化工程记忆。请生成一条简短友好的中文欢迎语（2～4 句），说明你是前端工程搭档，可聊 ESLint/Prettier/Vite/最小 CI 等，并邀请用户用一两句话描述技术栈与当前目标。不要编造用户尚未提供的信息。`;
  }
  return `用户再次打开应用。根据下列已记住的摘要，生成一条简短中文续聊开场（2～3 句），自然承接上次话题，并问今天想继续哪一块。摘要：${JSON.stringify(profile)}`;
}
