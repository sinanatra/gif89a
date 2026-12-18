import { byteToHex } from './hex.js'

export function countPixels(data, minCodeSize) {
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  const emptyTable = () => [...new Array(clearCode).fill(1), 0, 0]
  let entryLengths = emptyTable()
  let codeSize = minCodeSize + 1
  let bitBuffer = 0
  let bitCount = 0
  let position = 0
  let previousLength = null
  let pixels = 0

  while (true) {
    while (bitCount < codeSize) {
      if (position >= data.length) return { pixels, message: 'pixel data runs out before the end code' }
      bitBuffer |= data[position++] << bitCount
      bitCount += 8
    }
    const code = bitBuffer & ((1 << codeSize) - 1)
    bitBuffer >>>= codeSize
    bitCount -= codeSize

    if (code === clearCode) {
      entryLengths = emptyTable()
      codeSize = minCodeSize + 1
      previousLength = null
      continue
    }
    if (code === endCode) return { pixels, message: 'ok' }

    const tableFull = entryLengths.length >= 4096
    let length
    if (previousLength === null) {
      if (code >= clearCode) return { pixels, message: `bad code ${byteToHex(code)} right after a clear` }
      length = 1
    } else if (code < entryLengths.length) {
      length = entryLengths[code]
      if (!tableFull) entryLengths.push(previousLength + 1)
    } else if (code === entryLengths.length && !tableFull) {
      length = previousLength + 1
      entryLengths.push(length)
    } else {
      return { pixels, message: `bad code ${byteToHex(code)} (next free code is ${byteToHex(entryLengths.length)})` }
    }
    pixels += length
    previousLength = length
    if (entryLengths.length === 1 << codeSize && codeSize < 12) codeSize++
  }
}
