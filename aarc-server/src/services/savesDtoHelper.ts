import { formatTime, unixMillis } from '../lib/time'

export interface SaveDtoInternal {
  [key: string]: any
}

/** 将 Saves 表行映射为 SaveDto 字段（未做 enrich） */
export function rowToDto(row: any): SaveDtoInternal {
  const lastActive = formatTime(row.LastActive)
  return {
    id: row.Id,
    name: row.Name,
    miniUrl: null,
    version: row.Version ?? null,
    ownerUserId: row.OwnerUserId,
    ownerName: null,
    intro: row.Intro ?? null,
    staCount: row.StaCount ?? 0,
    lineCount: row.LineCount ?? 0,
    priority: row.Priority ?? 0,
    lastActive,
    lastActiveUnix: unixMillis(row.LastActive),
    allowRequesterView: false,
    allowRequesterEdit: false,
    allowRequesterFork: false,
    allowOthersEdit: false,
    editingByUserId: 0,
    editingByUserName: null,
    collabEnabled: false,
    commentCount: 0,
    latestWarnContent: null,
    latestWarnCreated: null,
    latestWarnBy: null,
    latestRuleCommentId: 0,
    latestRuleContent: null,
    latestRuleCreated: null,
    isFavorited: false,
    favoriteId: 0,
    _heartbeatAt: row.HeartbeatAt,
    _heartbeatUserId: row.HeartbeatUserId ?? 0,
  }
}
