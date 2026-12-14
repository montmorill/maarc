import { getConfig } from '../config'
import { CollabRoomManager } from '../collab/roomManager'

export const collabRoomManager = new CollabRoomManager(getConfig().Collab)

// 本模块负责装配宽限期关房广播回调；WS 层启动后会注册
export function setCollabRoomManagerNotifier(fn: (saveId: number) => void) {
  collabRoomManager.graceCloseNotifier = fn
}
