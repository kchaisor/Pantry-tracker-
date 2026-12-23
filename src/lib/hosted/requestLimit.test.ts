import { describe, expect, it } from 'vitest'
import { MAX_API_BODY_BYTES, bodyExceedsLimit } from './requestLimit.ts'

describe('pantry API body limit', () => {
  it('allows a body at the limit and rejects a larger one', () => {
    expect(bodyExceedsLimit(MAX_API_BODY_BYTES)).toBe(false)
    expect(bodyExceedsLimit(MAX_API_BODY_BYTES + 1)).toBe(true)
  })
})
