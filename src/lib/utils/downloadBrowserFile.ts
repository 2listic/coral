export function downloadBrowserFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name.split(/[\\/]/).at(-1) || 'download'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// File System Access is optional. Ask for the destination while the click
// still has user activation, before fetching even the first chunk.
export async function browserFileWriter(name: string) {
  const picker = (
    window as Window & {
      showSaveFilePicker?: (options: {
        suggestedName: string
      }) => Promise<FileSystemFileHandle>
    }
  ).showSaveFilePicker
  if (!picker) return undefined
  try {
    const file = await picker.call(window, {
      suggestedName: name.split(/[\\/]/).at(-1) || 'download',
    })
    return await file.createWritable()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      return null
    throw error
  }
}
