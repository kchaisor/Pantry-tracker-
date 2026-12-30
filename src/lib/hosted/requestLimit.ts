export const MAX_API_BODY_BYTES = 1_048_576

export function bodyExceedsLimit(byteLength: number): boolean {
  return byteLength > MAX_API_BODY_BYTES
}
