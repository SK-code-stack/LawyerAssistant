import { ChatMessage } from "./types";

/**
 * Sends conversation message to streaming endpoint POST /api/chat
 */
export async function streamChatResponse(
  messages: ChatMessage[],
  onChunk: (textChunk: string) => void,
  onComplete: (fullText: string) => void,
  onError: (errorMsg: string) => void
): Promise<void> {
  try {
    const formattedHistory = messages.slice(-10).map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.text,
    }));

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: formattedHistory }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || "Chambers AI se rabta nahi ho saka.");
    }

    if (!response.body) {
      throw new Error("Empty response stream");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulated = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n\n");

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const dataStr = line.replace("data: ", "").trim();
          if (dataStr === "[DONE]") {
            continue;
          }
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.text) {
              accumulated += parsed.text;
              onChunk(accumulated);
            }
          } catch {
            // direct text chunk fallback
            if (dataStr) {
              accumulated += dataStr;
              onChunk(accumulated);
            }
          }
        }
      }
    }

    onComplete(accumulated);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Chambers AI rabta mein rukawat.";
    onError(msg);
  }
}

/**
 * Calls POST /api/transliterate
 */
export async function transliterateUrdu(text: string): Promise<string> {
  try {
    const res = await fetch("/api/transliterate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      return text;
    }
    const data = await res.json();
    return data.roman || text;
  } catch {
    return text;
  }
}
