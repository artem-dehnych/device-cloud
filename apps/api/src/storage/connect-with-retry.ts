export interface RetryOptions {
  delayMs: number;
  onFailure?: (error: Error, attempt: number) => void;
  signal?: AbortSignal;
}

/**
 * Opens a connection, retrying forever until it succeeds or the signal aborts.
 * Never throws: a database that is down at startup must not crash the service.
 * Returns whether the connection was opened.
 */
export async function connectWithRetry(open: () => Promise<unknown>, options: RetryOptions): Promise<boolean> {
  for (let attempt = 1; !options.signal?.aborted; attempt += 1) {
    try {
      await open();
      return true;
    } catch (error) {
      options.onFailure?.(error instanceof Error ? error : new Error(String(error)), attempt);
    }
    if (options.signal?.aborted) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, options.delayMs));
  }
  return false;
}
