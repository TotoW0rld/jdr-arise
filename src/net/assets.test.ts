import { describe, expect, it } from 'vitest'
import { GLB_PREFIX, isImage, isModel, MAX_MODEL_BYTES } from './assets'

const glb = (bytes: number) => GLB_PREFIX + btoa('glTF' + '\0'.repeat(bytes - 4))

describe('assets', () => {
  it('accepte une figurine .glb jusqu’à 5 Mo', () => {
    expect(isModel(glb(100))).toBe(true)
    expect(isModel(glb(MAX_MODEL_BYTES))).toBe(true)
    expect(isModel(glb(MAX_MODEL_BYTES + 1))).toBe(false)
  })
  it('refuse un faux .glb ou un mauvais type', () => {
    expect(isModel(GLB_PREFIX + btoa('PK\x03\x04'))).toBe(false)
    expect(isModel(glb(100).replace(GLB_PREFIX, 'data:application/octet-stream;base64,'))).toBe(false)
    expect(isModel(null)).toBe(false)
  })
  it('une figurine n’est pas une image et inversement', () => {
    expect(isImage(glb(100))).toBe(false)
    expect(isModel('data:image/png;base64,AAAA')).toBe(false)
    expect(isImage('data:image/png;base64,AAAA')).toBe(true)
  })
})
