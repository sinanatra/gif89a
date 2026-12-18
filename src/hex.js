export function parseHex(text) {
  const bytes = []
  const lineOfByte = []
  const charOfByte = []
  const lines = text.split('\n')
  let firstDigit = null
  let lineStart = 0

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lineIndex + 1
    const code = lines[lineIndex].split('#')[0]
    for (let column = 0; column < code.length; column++) {
      const char = code[column]
      if (/\s/.test(char)) continue
      if (!/[0-9a-fA-F]/.test(char)) {
        return { error: { line, message: `'${char}' is not a hex digit (use # for comments)` } }
      }
      if (firstDigit === null) {
        firstDigit = { char, line, position: lineStart + column }
      } else {
        bytes.push(parseInt(firstDigit.char + char, 16))
        lineOfByte.push(firstDigit.line)
        charOfByte.push(firstDigit.position)
        firstDigit = null
      }
    }
    lineStart += lines[lineIndex].length + 1
  }

  if (firstDigit !== null) {
    return { error: { line: firstDigit.line, message: 'odd number of hex digits: a byte is missing a digit' } }
  }
  return { bytes: new Uint8Array(bytes), lineOfByte, charOfByte }
}

export function byteToHex(byte) {
  return byte.toString(16).padStart(2, '0').toUpperCase()
}
