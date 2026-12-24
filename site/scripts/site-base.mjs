export const preview = process.env.CORAL_PREVIEW_PR
const project = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'coral'
export const base = `/${project}${preview ? `/pr${preview}` : ''}`
