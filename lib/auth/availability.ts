type ServiceError = { status?: number; name?: string; code?: string };

// Treat a transport failure separately from an absent/invalid session.
export function isAuthUnavailable(error: ServiceError | null) {
  if (!error) return false;
  const status = error.status ?? 0;
  return error.name === "AuthRetryableFetchError" || status === 0 ||
    status === 408 || status === 429 || status >= 500;
}

export function loginFailureMessage(error: ServiceError, georgian: boolean) {
  if (error.status === 429) return georgian
    ? "ძალიან ბევრი მცდელობაა. ცოტა ხანში ისევ სცადე."
    : "Too many attempts. Please try again later.";
  if (isAuthUnavailable(error)) return georgian
    ? "შესვლის სერვისი დროებით მიუწვდომელია. ცოტა ხანში ისევ სცადე."
    : "Sign-in is temporarily unavailable. Please try again shortly.";
  return georgian ? "ელფოსტა ან პაროლი არასწორია." : "The email or password is incorrect.";
}

// Only used by interactive sign-in and session checks, never by checkout writes.
export const authFetch: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const signal = init?.signal;
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 5000);
  try {
    return await fetch(input, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
};
