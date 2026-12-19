const files = import.meta.glob('../presets/*.hex', { query: '?raw', import: 'default' })

export const presets = Object.entries(files).map(([path, load]) => ({
  name: path.split('/').at(-1).replace('.hex', ''),
  load,
}))
