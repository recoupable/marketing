/** Only for a response with no confirmed saved receipt. Never inspect its private body. */
export function inquiryFailureKind(status: number) {
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "access_denied";
  if (status === 400 || status === 413 || status === 415 || status === 422)
    return "invalid_request";
  if (status >= 500 && status <= 599) return "service_unavailable";
  if (status >= 200 && status <= 299) return "unconfirmed_receipt";
  return "unexpected_status";
}
