export function downloadBrowserFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name.split(/[\\/]/).at(-1) || 'download'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
