import { eq, and } from 'drizzle-orm'
import { getDrizzle } from '../db/client'
import { saveFolders, saves } from '../db/schema'
import { UserType } from '../types'

export class NewestSavesCacheService {
  readonly Capacity = 16
  private memberSet = new Set<number>()
  private memberOrder: number[] = []
  private touristSet = new Set<number>()
  private touristOrder: number[] = []

  private pick(forAuditor: boolean) {
    return forAuditor
      ? { set: this.touristSet, getOrder: () => this.touristOrder, setOrder: (o: number[]) => { this.touristOrder = o } }
      : { set: this.memberSet, getOrder: () => this.memberOrder, setOrder: (o: number[]) => { this.memberOrder = o } }
  }

  GetNewestSaveIds(forAuditor: boolean): number[] | null {
    const { getOrder } = this.pick(forAuditor)
    const order = getOrder()
    if (order.length === 0) return null
    return order.slice()
  }

  Initialize(isTourist: boolean, ids: number[]) {
    const { set, getOrder, setOrder } = this.pick(isTourist)
    if (getOrder().length > 0) return
    const order: number[] = []
    for (const id of ids.slice(0, this.Capacity)) {
      set.add(id)
      order.push(id)
    }
    setOrder(order)
  }

  Touch(saveId: number, isTourist: boolean) {
    const { set, getOrder, setOrder } = this.pick(isTourist)
    let order = getOrder().filter(x => x !== saveId)
    set.delete(saveId)
    order.unshift(saveId)
    set.add(saveId)
    while (order.length > this.Capacity) {
      const last = order.pop()!
      set.delete(last)
    }
    setOrder(order)
  }

  Remove(saveId: number, isTourist: boolean) {
    const { set, getOrder, setOrder } = this.pick(isTourist)
    if (!set.has(saveId)) return
    set.delete(saveId)
    setOrder(getOrder().filter(x => x !== saveId))
  }

  Migrate(saveId: number, fromTourist: boolean) {
    this.Remove(saveId, fromTourist)
    this.Touch(saveId, !fromTourist)
  }

  MigrateForUser(userId: number, oldType: UserType, newType: UserType) {
    if (oldType === newType) return
    const fromTourist = oldType === UserType.Tourist
    const toTourist = newType === UserType.Tourist
    if (fromTourist === toTourist) return
    const db = getDrizzle()
    const ids = db.select({ id: saves.Id }).from(saves)
      .where(and(eq(saves.OwnerUserId, userId), eq(saves.Deleted, false))).all() as Array<{ id: number }>
    for (const row of ids) this.Migrate(row.id, fromTourist)
  }
}

export const newestSavesCache = new NewestSavesCacheService()

export interface SaveFolderCacheNode {
  parentFolderId: number
  name: string
}

export class SaveFolderTreeCacheService {
  private tree = new Map<number, SaveFolderCacheNode>()
  private initialized = false

  EnsureInitialized(db: any = getDrizzle()) {
    if (this.initialized) return
    const folders = db.select({ id: saveFolders.Id, parent: saveFolders.ParentFolderId, name: saveFolders.Name })
      .from(saveFolders).where(eq(saveFolders.Deleted, false)).all() as Array<{ id: number; parent: number; name: string }>
    for (const f of folders) this.tree.set(f.id, { parentFolderId: f.parent, name: f.name })
    this.initialized = true
  }

  GetNode(folderId: number) {
    return this.tree.get(folderId)
  }
  GetParentFolderId(folderId: number) {
    return this.tree.get(folderId)?.parentFolderId
  }
  GetName(folderId: number) {
    return this.tree.get(folderId)?.name
  }
  AddOrUpdate(folderId: number, parentFolderId: number, name: string) {
    this.tree.set(folderId, { parentFolderId, name })
  }
  Remove(folderId: number) {
    this.tree.delete(folderId)
  }
  GetAll() {
    return new Map(this.tree)
  }
}

export const saveFolderTreeCache = new SaveFolderTreeCacheService()
