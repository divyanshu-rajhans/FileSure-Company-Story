import Groq from "groq-sdk";
import { answerCompanyQuestion, chatTools } from "@/chat/groq";
import { chatRequestSchema } from "@/chat/schema";
import { loadCompanySnapshot } from "@/company/snapshot/load";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "This request must come from the dashboard." }, { status: 403 });
  }
  const body = await request.text();
  if (body.length > 50_000) return Response.json({ error: "Conversation is too long. Clear the chat and try again." }, { status: 413 });
  let input: unknown;
  try { input = JSON.parse(body); } catch {
    return Response.json({ error: "Invalid chat request." }, { status: 400 });
  }
  if (!chatRequestSchema.safeParse(input).success) return Response.json({ error: "Send a question of up to 4,000 characters." }, { status: 400 });
  if (!process.env.GROQ_API_KEY) return Response.json({ error: "Chat is awaiting a server-side GROQ_API_KEY configuration." }, { status: 503 });
  try {
    const snapshot = await loadCompanySnapshot();
    if (snapshot.status === "invalid" || snapshot.status === "empty") return Response.json({ error: "No usable company dataset is available for chat." }, { status: 503 });
    const client = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 15000 });
    const result = await answerCompanyQuestion(input, snapshot, (messages, required) =>
      client.chat.completions.create({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        messages, tools: chatTools, tool_choice: required ? "required" : "auto",
        temperature: 0, max_completion_tokens: 1200,
      }, { signal: request.signal }));
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Groq.AuthenticationError) return Response.json({ error: "Groq rejected the API key. Check the server-side GROQ_API_KEY configuration." }, { status: 503 });
    if (error instanceof Groq.NotFoundError || error instanceof Groq.PermissionDeniedError) return Response.json({ error: "The configured Groq model is unavailable to this account. Check GROQ_MODEL and model access." }, { status: 503 });
    if (error instanceof Groq.APIConnectionError) return Response.json({ error: "Could not connect to Groq. Please try again shortly." }, { status: 503 });
    if (error instanceof Groq.RateLimitError) return Response.json({ error: "Chat is busy. Please try again shortly." }, { status: 429 });
    return Response.json({ error: "The assistant could not complete this request. Please try again." }, { status: 502 });
  }
}

