import { ARCHIVE_BUILD_INFO } from './buildArchiveInfo'

interface RawBuildInfo {
  version?: string
  commit?: string
  commitShort?: string
  commitTime?: string
  buildTime?: string
}

declare const __KEY_TRAIL_BUILD_INFO__: RawBuildInfo | undefined

const definedBuildInfo =
  typeof __KEY_TRAIL_BUILD_INFO__ === 'undefined'
    ? {}
    : __KEY_TRAIL_BUILD_INFO__

function normalize(value: string | undefined): string {
  if (!value || value.startsWith('$Format:')) {
    return ''
  }
  return value
}

function shortCommit(commit: string): string {
  return commit.length > 7 ? commit.slice(0, 7) : commit
}

export const BUILD_INFO = {
  version: normalize(definedBuildInfo.version) || '0.0.0',
  commit:
    normalize(definedBuildInfo.commit) || normalize(ARCHIVE_BUILD_INFO.commit),
  commitShort:
    normalize(definedBuildInfo.commitShort) ||
    normalize(ARCHIVE_BUILD_INFO.commitShort) ||
    shortCommit(
      normalize(definedBuildInfo.commit) || normalize(ARCHIVE_BUILD_INFO.commit),
    ),
  commitTime:
    normalize(definedBuildInfo.commitTime) ||
    normalize(ARCHIVE_BUILD_INFO.commitTime),
  buildTime: normalize(definedBuildInfo.buildTime),
  archiveSubject: normalize(ARCHIVE_BUILD_INFO.subject),
} as const

export function formatBuildTimestamp(value: string): string {
  if (!value) {
    return 'unknown'
  }
  return value.replace('T', ' ').slice(0, 16)
}

export function getRevisionLabel(): string {
  return BUILD_INFO.commitShort || 'unknown'
}
