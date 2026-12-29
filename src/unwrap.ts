/** The fields of an API answer, sent either at the top level or under `data`. */
export function unwrap(res: Record<string, unknown> | undefined): Record<string, unknown> {
  const data = res?.data;
  return data && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : res ?? {};
}
