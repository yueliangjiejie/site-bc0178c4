// Only this free model may receive document requests. Never use GEO or coding credentials.
export const documentModel = "glm-4.7-flash";

export function zhipuReady(env) {
  return env.SHIPSITE_ENVIRONMENT === "production" && env.DOCUMENT_MODEL === documentModel &&
    !!env.ZHIPU_API_KEY?.trim();
}

export async function generateSections(env, messages) {
  if (!zhipuReady(env)) throw new Error("Document model not configured");
  const request = () => fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(60000),
    headers: {"content-type":"application/json", authorization:"Bearer " + env.ZHIPU_API_KEY.trim()},
    body: JSON.stringify({
      model: documentModel, thinking: {type:"disabled"}, response_format:{type:"json_object"},
      messages, temperature:0.2, max_tokens:2000,
    }),
  });
  let response = await request();
  if (response.status === 429) {
    const delay = Number(response.headers.get("Retry-After") ?? 3);
    if (delay >= 0 && delay <= 5) {
      await response.body?.cancel();
      await new Promise(resolve => setTimeout(resolve, Math.max(1, delay) * 1000));
      response = await request();
    }
  }
  if (!response.ok) return {error:response.status};
  const data = await response.json();
  const answer = data.choices?.[0];
  if (answer?.finish_reason !== "stop") return {error:502};
  return {response:answer.message?.content, usage:data.usage};
}
