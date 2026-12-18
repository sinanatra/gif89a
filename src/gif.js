import { byteToHex } from './hex.js'
import { countPixels } from './lzw.js'

const readWord = (bytes, offset) => bytes[offset] | (bytes[offset + 1] << 8)
const colourTableSize = flags => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0)
const afterShowing = ['', 'keep', 'clear', 'wipe']

export function checkGif(bytes) {
  const blocks = new Array(bytes.length)
  const result = { signature: '', width: 0, height: 0, colours: 0, problems: [], blocks }
  let position = 0
  const hasBytes = count => position + count <= bytes.length
  const mark = (offset, count, name) => {
    const block = { name }
    blocks.fill(block, offset, Math.min(offset + count, bytes.length))
  }
  const fail = (message, offset = position) => {
    result.problems.push({ offset, message })
    return result
  }

  const markColours = (offset, size) => {
    for (let index = 0; index < size / 3; index++) {
      const start = offset + index * 3
      const rgb = Array.from(bytes.subarray(start, start + 3), byteToHex).join('')
      mark(start, 3, `colour ${index} #${rgb}`)
    }
  }

  const readSubBlocks = () => {
    const offsets = []
    while (true) {
      if (!hasBytes(1)) return null
      const length = bytes[position]
      if (length === 0) {
        position++
        break
      }
      if (!hasBytes(1 + length)) return null
      for (let index = 1; index <= length; index++) offsets.push(position + index)
      position += 1 + length
    }
    return Uint8Array.from(offsets, offset => bytes[offset])
  }

  mark(0, 6, '"GIF89a"')
  if (!hasBytes(6)) return fail('too short: a GIF starts with 47 49 46 38 39 61 ("GIF89a")')
  const signature = String.fromCharCode(...bytes.subarray(0, 6))
  if (signature !== 'GIF89a' && signature !== 'GIF87a') return fail(`header reads "${signature}", expected "GIF89a"`)
  result.signature = signature
  position = 6
  if (!hasBytes(7)) return fail('file ends inside the screen size block (7 bytes after the header)')
  result.width = readWord(bytes, 6)
  result.height = readWord(bytes, 8)
  const globalTableSize = colourTableSize(bytes[10])
  mark(6, 4, `size ${result.width} × ${result.height}`)
  mark(10, 3, `${globalTableSize / 3} colours`)
  position = 13
  markColours(position, globalTableSize)
  if (!hasBytes(globalTableSize)) {
    return fail(`file ends inside the colour table (expected ${globalTableSize / 3} colours = ${globalTableSize} bytes)`)
  }
  result.colours = globalTableSize / 3
  position += globalTableSize

  let frameCount = 0
  while (true) {
    if (!hasBytes(1)) return fail('missing end byte 3B')
    const blockType = bytes[position]

    if (blockType === 0x3B) {
      mark(position, 1, 'end')
      mark(position + 1, bytes.length, 'ignored')
      break
    }

    if (blockType === 0x21) {
      const start = position
      if (!hasBytes(2)) return fail('file ends inside an extension')
      const type = bytes[position + 1]
      position += 2
      if (!readSubBlocks()) return fail(`extension ${byteToHex(type)} never ends (missing 00 terminator?)`, start)
      if (type === 0xF9) {
        const after = afterShowing[(bytes[start + 3] >> 2) & 7] ?? ''
        mark(start, position - start, `timing ${readWord(bytes, start + 4) / 100} s${after ? ', ' + after : ''}`)
      } else if (type === 0xFF) {
        const loops = readWord(bytes, start + 16)
        mark(start, position - start, loops === 0 ? 'loop forever' : `loop ${loops} times`)
      } else {
        mark(start, position - start, `special block ${byteToHex(type)}`)
      }
      continue
    }

    if (blockType === 0x2C) {
      const start = position
      const number = frameCount + 1
      if (!hasBytes(10)) return fail('file ends inside an image descriptor (2C + 9 bytes)')
      const x = readWord(bytes, position + 1)
      const y = readWord(bytes, position + 3)
      const width = readWord(bytes, position + 5)
      const height = readWord(bytes, position + 7)
      const outside = x + width > result.width || y + height > result.height
      mark(start, 10, `picture: x ${x} y ${y}, ${width}×${height}${outside ? ', OUTSIDE the screen' : ''}`)
      if (x + width > result.width) {
        result.problems.push({ offset: start, message: `picture ${number}: x ${x} + width ${width} goes past the screen width ${result.width}` })
      }
      if (y + height > result.height) {
        result.problems.push({ offset: start, message: `picture ${number}: y ${y} + height ${height} goes past the screen height ${result.height}` })
      }
      const localTableSize = colourTableSize(bytes[position + 9])
      position += 10
      markColours(position, localTableSize)
      if (!hasBytes(localTableSize)) return fail(`file ends inside the frame's local colour table (${localTableSize} bytes)`)
      position += localTableSize
      if (!hasBytes(1)) return fail('missing LZW minimum code size byte')
      const minCodeSize = bytes[position]
      if (minCodeSize < 2 || minCodeSize > 8) return fail(`LZW minimum code size is ${minCodeSize}, must be 2..8`)
      const pixelStart = position
      position++
      const data = readSubBlocks()
      if (!data) return fail('pixel data never ends (missing 00 terminator?)', start)

      const { pixels, message } = countPixels(data, minCodeSize)
      const expected = width * height
      mark(pixelStart, position - pixelStart, `${pixels} of ${expected} pixels`)
      frameCount = number
      if (message !== 'ok') result.problems.push({ offset: start, message: `picture ${number}: ${message}` })
      else if (pixels !== expected) {
        result.problems.push({ offset: start, message: `picture ${number}: decoded ${pixels} pixels, expected ${expected}` })
      }
      continue
    }

    return fail(`unexpected byte ${byteToHex(blockType)}: expected 21 (extension), 2C (image) or 3B (end)`)
  }

  if (!frameCount) result.problems.push({ offset: position, message: 'no frames (an image starts with 2C)' })
  return result
}
