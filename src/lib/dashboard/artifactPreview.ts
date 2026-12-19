import type { RunArtifact } from '../types/executionService'

export function isTextArtifact(artifact: RunArtifact) {
  const mediaType = artifactMediaType(artifact)
  return (
    mediaType.startsWith('text/') ||
    mediaType === 'application/json' ||
    mediaType === 'application/xml' ||
    (mediaType === 'application/octet-stream' &&
      /\.(txt|log|csv|tsv|md|json|xml|prm)$/i.test(artifact.name))
  )
}

export function artifactMediaType(artifact: RunArtifact) {
  const type = artifact.media_type.split(';', 1)[0].trim().toLowerCase()
  if (type !== 'application/octet-stream') return type
  if (/\.png$/i.test(artifact.name)) return 'image/png'
  if (/\.mp4$/i.test(artifact.name)) return 'video/mp4'
  return type
}

export function artifactPreviewKind(artifact: RunArtifact) {
  const type = artifactMediaType(artifact)
  if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(type))
    return 'image'
  if (type === 'video/mp4') return 'video'
  if (isTextArtifact(artifact)) return 'text'
}
