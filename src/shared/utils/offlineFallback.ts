/**
 * Returns true when an error from an online AI provider indicates a crisis/outage
 * where offering a permission-based switch to local Ollama makes sense.
 * Deliberately excludes user aborts and malformed local requests.
 */
export function isOfflineCrisisError(errorMessage?: string, code?: string): boolean {
  if (!errorMessage && !code) return false;
  if (code === 'ABORTED') return false;

  if (
    code === 'NETWORK_ERROR' ||
    code === 'STREAM_READ_ERROR' ||
    code === 'HTTP_402' ||
    code === 'HTTP_429' ||
    code === 'HTTP_502' ||
    code === 'HTTP_503' ||
    code === 'HTTP_504'
  ) {
    return true;
  }

  const text = errorMessage ?? '';
  return /network error|unable to reach|fetch failed|rate limit|quota|temporarily unavailable|insufficient.*credits|no (openrouter|gemini|groq) api key|not configured|offline|timed out|ENOTFOUND|ECONNREFUSED/i.test(
    text
  );
}
