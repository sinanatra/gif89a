export function toggleComment(editor) {
  const text = editor.value
  const start = text.lastIndexOf('\n', editor.selectionStart - 1) + 1
  const selectionEnd = editor.selectionEnd > editor.selectionStart && text[editor.selectionEnd - 1] === '\n'
    ? editor.selectionEnd - 1
    : editor.selectionEnd
  const lineEnd = text.indexOf('\n', selectionEnd)
  const end = lineEnd === -1 ? text.length : lineEnd

  const lines = text.slice(start, end).split('\n')
  const filled = lines.filter(line => line.trim() !== '')
  const allCommented = filled.length > 0 && filled.every(line => line.trimStart().startsWith('#'))

  const changed = lines.map(line => {
    if (line.trim() === '') return line
    if (allCommented) return line.replace(/^(\s*)# ?/, '$1')
    return '# ' + line
  })
  const replacement = changed.join('\n')

  editor.setSelectionRange(start, end)
  // execCommand keeps the browser's undo history, setting .value would wipe it
  document.execCommand('insertText', false, replacement)
  editor.setSelectionRange(start, start + replacement.length)
}
