/** Keep the displayed origin and the URL handed to the OS in agreement. */
export function webUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    if (!url.username && !url.password) return url
  } catch {
    // Invalid Markdown destinations stay plain text.
  }
}
