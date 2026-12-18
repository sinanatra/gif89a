export function drawDiagram(lineText, groups) {
  const bracketRow = new Array(lineText.length).fill(' ')
  const nameRows = []

  for (const { from, to, block } of groups) {
    const { name } = block
    const width = to - from
    let bracket
    if (width >= name.length + 4) {
      const fill = width - name.length - 4
      const left = Math.floor(fill / 2)
      bracket = '└' + '─'.repeat(left) + ' ' + name + ' ' + '─'.repeat(fill - left) + '┘'
    } else {
      bracket = '└' + '─'.repeat(width - 2) + '┘'
      placeName(nameRows, from, name)
    }
    for (let index = 0; index < bracket.length; index++) bracketRow[from + index] = bracket[index]
  }

  return [lineText, bracketRow.join(''), ...nameRows.map(row => row.join(''))]
    .map(row => row.trimEnd())
    .join('\n')
}

function placeName(rows, column, name) {
  let row = rows.find(cells => cells.slice(column, column + name.length + 1).every(cell => cell === ' '))
  if (!row) {
    row = []
    rows.push(row)
  }
  while (row.length < column + name.length + 1) row.push(' ')
  for (let index = 0; index < name.length; index++) row[column + index] = name[index]
}
