import type { RunArtifact } from '../types/executionService'

export function isTextArtifact(artifact: RunArtifact) {
  const mediaType = artifact.media_type.split(';', 1)[0].trim().toLowerCase()
  return (
    mediaType.startsWith('text/') ||
    mediaType === 'application/json' ||
    mediaType === 'application/xml' ||
    (mediaType === 'application/octet-stream' &&
      /\.(txt|log|csv|tsv|md|json|xml|prm)$/i.test(artifact.name))
  )
}
