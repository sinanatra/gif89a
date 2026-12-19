import { parseHex } from './hex.js'
import { checkGif } from './gif.js'
import { toggleComment } from './comments.js'
import { drawDiagram } from './diagram.js'
import { presets } from './presets.js'
import template from './template.hex?raw'

const editor = document.getElementById('code')
const gutter = document.getElementById('gutter')
const preview = document.getElementById('out')
const stage = document.getElementById('stage')
const output = document.getElementById('console')
const explanation = document.getElementById('explain')
const exportButton = document.getElementById('export')
const presetMenu = document.getElementById('presets')

let previewUrl = null
let errorLines = new Set()
let charOfByte = []
let blocks = []

function run() {
  localStorage.setItem('gif-hex', editor.value)
  errorLines = new Set()
  const messages = []
  const print = (text, className = '') => messages.push(`<span class="${className}">${escapeHtml(text)}</span>`)

  const parsed = parseHex(editor.value)
  charOfByte = parsed.charOfByte ?? []
  blocks = []
  if (parsed.error) {
    errorLines.add(parsed.error.line)
    print(`line ${parsed.error.line}: ${parsed.error.message}`, 'error')
  } else {
    const bytes = parsed.bytes
    const gif = checkGif(bytes)
    blocks = gif.blocks
    print(`${bytes.length} bytes`)
    if (gif.signature) print(`${gif.signature}  ${gif.width}×${gif.height}  ${gif.colours} colours`)
    for (const problem of gif.problems) {
      const lastByte = parsed.lineOfByte.length - 1
      const line = parsed.lineOfByte[Math.min(problem.offset, lastByte)] ?? 1
      errorLines.add(line)
      print(`line ${line} (byte ${problem.offset}): ${problem.message}`, 'error')
    }
    showPreview(bytes)
  }

  output.innerHTML = messages.join('\n') + '\n'
  drawGutter()
  explain()
}

function explain() {
  const text = editor.value
  const cursor = editor.selectionStart
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1
  const lineEnd = text.indexOf('\n', cursor) === -1 ? text.length : text.indexOf('\n', cursor)
  const groups = []
  charOfByte.forEach((start, index) => {
    if (start < lineStart || start >= lineEnd || !blocks[index]) return
    const column = start - lineStart
    const last = groups.at(-1)
    if (last && last.block === blocks[index]) last.to = column + 2
    else groups.push({ block: blocks[index], from: column, to: column + 2 })
  })
  explanation.textContent = groups.length ? drawDiagram(text.slice(lineStart, lineEnd), groups) : ''
}

function showPreview(bytes) {
  if (previewUrl) URL.revokeObjectURL(previewUrl)
  previewUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/gif' }))
  preview.onerror = () => {
    output.innerHTML += '<span class="error">the browser could not draw this</span>'
  }
  preview.onload = fitPreview
  preview.src = previewUrl
}

function drawGutter() {
  const lineCount = editor.value.split('\n').length
  let html = ''
  for (let line = 1; line <= lineCount; line++) {
    html += errorLines.has(line) ? `<span class="error">${line}</span>\n` : `${line}\n`
  }
  gutter.innerHTML = html
  gutter.scrollTop = editor.scrollTop
}

// Whole-number scale so every GIF pixel becomes an even square on screen.
function fitPreview() {
  const width = preview.naturalWidth
  const height = preview.naturalHeight
  if (!width) return
  const margin = 32
  const availableHeight = stage.clientHeight - margin
  const scale = Math.max(1, Math.floor(Math.min((stage.clientWidth - margin) / width, availableHeight / height)))
  preview.style.width = `${width * scale}px`
  preview.style.height = `${height * scale}px`
}

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

let typingTimer
editor.addEventListener('input', () => {
  drawGutter()
  clearTimeout(typingTimer)
  typingTimer = setTimeout(run, 300)
})
editor.addEventListener('keyup', explain)
editor.addEventListener('click', explain)
editor.addEventListener('scroll', () => {
  gutter.scrollTop = editor.scrollTop
})
editor.addEventListener('keydown', event => {
  if (event.key === '/' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    toggleComment(editor)
  }
  const isUndo = event.key === 'z' && (event.metaKey || event.ctrlKey) && !event.shiftKey
  if (isUndo && editor.value === presetText) {
    event.preventDefault()
    presetText = null
    replaceText(textBeforePreset)
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    document.execCommand('insertText', false, '  ')
  }
})

exportButton.onclick = () => {
  if (!previewUrl) return
  const link = document.createElement('a')
  link.href = previewUrl
  link.download = 'out.gif'
  link.click()
}

for (const { name } of presets) presetMenu.add(new Option(name))
presetMenu.onchange = () => {
  openPreset(presets.find(preset => preset.name === presetMenu.value))
  presetMenu.value = ''
}

let presetText = null
let textBeforePreset = null

async function openPreset(preset) {
  try {
    const text = await preset.load()
    if (editor.value !== presetText) textBeforePreset = editor.value
    presetText = text
    replaceText(text)
  } catch (error) {
    output.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`
  }
}

function replaceText(text) {
  editor.value = text
  editor.focus()
  editor.setSelectionRange(0, 0)
  editor.scrollTop = 0
  run()
}

window.addEventListener('resize', fitPreview)

const main = document.querySelector('main')
const divider = document.getElementById('divider')
divider.addEventListener('pointerdown', event => {
  divider.setPointerCapture(event.pointerId)
  divider.onpointermove = move => {
    const percent = (move.clientX / main.clientWidth) * 100
    main.style.gridTemplateColumns = `${Math.min(90, Math.max(10, percent))}% auto 1fr`
    fitPreview()
  }
})
divider.addEventListener('pointerup', () => {
  divider.onpointermove = null
})

editor.value = localStorage.getItem('gif-hex') ?? template
run()
