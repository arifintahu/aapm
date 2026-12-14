/** A message a person can act on, from whatever was thrown. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (/user (rejected|denied|closed)|rejected the request|popup.*closed/i.test(msg)) return 'Cancelled.';
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      return 'Cannot reach the relayer. Check that the API is running, then try again.';
    }
    return msg;
  }
  if (typeof err === 'string') return err;
  return 'Something went wrong. Try again.';
}
