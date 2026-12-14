import fs from 'node:fs'
import path from 'node:path'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { dataPath } from '../config'
import { RqEx } from '../lib/errors'
import { md5Hex } from '../lib/md5'
import { formatTime } from '../lib/time'
import type { SaveBackupInfo, ClientArtifactInfo } from '../types'

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

// ---------------- SaveBackupFileService ----------------
export class SaveBackupFileService {
  readonly backupFileBaseDir = 'Data/Backups'
  readonly backupFileMaxCountPerId = 8
  readonly backupFileCreateThresholdMins = 20

  private get baseDir() {
    return dataPath(this.backupFileBaseDir)
  }

  Write(data: string, cvsId: number, mustBackup: boolean) {
    ensureDir(this.baseDir)
    const cvsDirPath = path.join(this.baseDir, String(cvsId))
    ensureDir(cvsDirPath)
    this.cleanupDir(cvsDirPath)
    let latestSave = 0
    for (const name of fs.readdirSync(cvsDirPath)) {
      try {
        const st = fs.statSync(path.join(cvsDirPath, name))
        if (st.mtimeMs > latestSave) latestSave = st.mtimeMs
      } catch { /* ignore */ }
    }
    const lastBackupVeryClose = latestSave + this.backupFileCreateThresholdMins * 60 * 1000 > Date.now()
    if (!mustBackup && lastBackupVeryClose) return
    const now = new Date()
    const fileNameBase = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}-${String(now.getMilliseconds()).padStart(3, '0')}`
    const fileNameJson = `${fileNameBase}.json`
    const fileNameZip = `${fileNameBase}.zip`
    const zipData = zipSync({ [fileNameJson]: strToU8(data) })
    fs.writeFileSync(path.join(cvsDirPath, fileNameZip), zipData)
  }

  private cleanupDir(cvsDir: string): number {
    let deleteCount = 0
    if (!fs.existsSync(cvsDir)) return deleteCount
    const files = fs.readdirSync(cvsDir)
      .map(name => {
        const p = path.join(cvsDir, name)
        try { return { p, mtime: fs.statSync(p).mtimeMs } } catch { return null }
      })
      .filter((x): x is { p: string; mtime: number } => !!x)
      .sort((a, b) => a.mtime - b.mtime)
    if (files.length > this.backupFileMaxCountPerId) {
      deleteCount = files.length - this.backupFileMaxCountPerId
      for (const f of files.slice(0, deleteCount)) {
        try { fs.rmSync(f.p, { force: true }) } catch { /* ignore */ }
      }
    }
    return deleteCount
  }

  CleanupForAll(): number {
    let deleteCount = 0
    if (!fs.existsSync(this.baseDir)) return deleteCount
    for (const name of fs.readdirSync(this.baseDir)) {
      const p = path.join(this.baseDir, name)
      try {
        if (fs.statSync(p).isDirectory()) deleteCount += this.cleanupDir(p)
      } catch { /* ignore */ }
    }
    return deleteCount
  }

  GetBackupList(cvsId: number): SaveBackupInfo[] {
    const dir = path.join(this.baseDir, String(cvsId))
    if (!fs.existsSync(dir)) return []
    const zips = fs.readdirSync(dir)
      .filter(n => n.endsWith('.zip'))
      .map(name => {
        const p = path.join(dir, name)
        const st = fs.statSync(p)
        return { name, size: st.size, ctime: st.birthtimeMs || st.mtimeMs, mtime: st.mtimeMs }
      })
      .sort((a, b) => b.mtime - a.mtime)
    return zips.map(z => ({
      fileName: z.name,
      fileSize: z.size,
      createTime: formatTime(new Date(z.ctime)),
    }))
  }

  GetBackupFile(cvsId: number, fileName: string): { filePath: string | null; fileName: string | null; fileSize: number } {
    const dir = path.join(this.baseDir, String(cvsId))
    const filePath = path.join(dir, fileName)
    const fullBase = path.resolve(dir)
    const fullPath = path.resolve(filePath)
    if (!fullPath.toLowerCase().startsWith(fullBase.toLowerCase()) || !fs.existsSync(filePath)) {
      return { filePath: null, fileName: null, fileSize: 0 }
    }
    const st = fs.statSync(filePath)
    return { filePath, fileName: path.basename(filePath), fileSize: st.size }
  }

  GetBackupFileAndDecompress(cvsId: number, fileName: string): string {
    const { filePath } = this.GetBackupFile(cvsId, fileName)
    if (!filePath) throw new RqEx('找不到该备份')
    try {
      const buf = fs.readFileSync(filePath)
      const entries = unzipSync(new Uint8Array(buf))
      const keys = Object.keys(entries)
      if (keys.length === 0) throw new Error('empty zip')
      const json = strFromU8(entries[keys[0]])
      JSON.parse(json)
      return json
    } catch {
      throw new RqEx('备份文件疑似损坏')
    }
  }
}

// ---------------- SaveMiniatureFileService ----------------
export class SaveMiniatureFileService {
  readonly miniFileBaseDir = 'Data/Miniatures'
  readonly miniFileAccessPath = '/mini'
  private urlCache = new Map<number, string | null>()

  private get baseDir() {
    return dataPath(this.miniFileBaseDir)
  }

  Write(input: Uint8Array, cvsId: number) {
    ensureDir(this.baseDir)
    const cvsDirPath = path.join(this.baseDir, String(cvsId))
    ensureDir(cvsDirPath)
    this.CleanUp(cvsDirPath)
    const now = new Date()
    const fileName = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}-${String(now.getMilliseconds()).padStart(3, '0')}.png`
    fs.writeFileSync(path.join(cvsDirPath, fileName), input)
    this.urlCache.set(cvsId, this.miniAccessUrl(String(cvsId), fileName))
  }

  GetUrl(id: number): string | null {
    if (this.urlCache.has(id)) return this.urlCache.get(id) ?? null
    const url = this.getUrlFromFs(id)
    this.urlCache.set(id, url)
    return url
  }

  CleanUp(cvsDir: string) {
    if (!fs.existsSync(cvsDir)) return
    const allFiles = fs.readdirSync(cvsDir)
      .map(name => {
        const p = path.join(cvsDir, name)
        const st = fs.statSync(p)
        return { name, p, ctime: st.birthtimeMs || st.mtimeMs }
      })
      .sort((a, b) => b.ctime - a.ctime)
    if (allFiles.length <= 1) return
    for (const file of allFiles.slice(1)) {
      try { fs.rmSync(file.p, { force: true }) } catch { /* ignore */ }
    }
    const cvsId = Number(path.basename(cvsDir))
    if (Number.isInteger(cvsId) && allFiles.length > 0) {
      this.urlCache.set(cvsId, this.miniAccessUrl(String(cvsId), allFiles[0].name))
    }
  }

  RefreshCache(id: number): string | null {
    this.urlCache.delete(id)
    return this.GetUrl(id)
  }

  private getUrlFromFs(id: number): string | null {
    const idStr = String(id)
    const dir = path.join(this.baseDir, idStr)
    if (!fs.existsSync(dir)) return null
    const files = fs.readdirSync(dir).map(name => {
      const st = fs.statSync(path.join(dir, name))
      return { name, ctime: st.birthtimeMs || st.mtimeMs }
    }).sort((a, b) => b.ctime - a.ctime)
    if (files.length > 0) return this.miniAccessUrl(idStr, files[0].name)
    return null
  }

  private miniAccessUrl(idStr: string, fileName: string) {
    return `${this.miniFileAccessPath}/${idStr}/${fileName}`
  }
}

// ---------------- SaveSvgFileService ----------------
export class SaveSvgFileService {
  readonly svgFileBaseDir = 'Data/Svgs'
  readonly svgFileAccessPath = '/save-svg'
  private existCache = new Map<number, boolean>()

  private get baseDir() {
    return dataPath(this.svgFileBaseDir)
  }
  private getFilePath(saveId: number) {
    return path.join(this.baseDir, `${saveId}.svg`)
  }
  Write(input: Uint8Array, saveId: number) {
    ensureDir(this.baseDir)
    fs.writeFileSync(this.getFilePath(saveId), input)
    this.existCache.set(saveId, true)
  }
  Exists(saveId: number): boolean {
    if (this.existCache.has(saveId)) return this.existCache.get(saveId)!
    const exists = fs.existsSync(this.getFilePath(saveId))
    this.existCache.set(saveId, exists)
    return exists
  }
  GetUrl(saveId: number): string | null {
    if (!this.Exists(saveId)) return null
    return `${this.svgFileAccessPath}/${saveId}.svg`
  }
  RefreshCache(saveId: number): string | null {
    this.existCache.delete(saveId)
    return this.GetUrl(saveId)
  }
}

// ---------------- UserFileService ----------------
export class UserFileService {
  readonly userFileBaseDir = 'Data/UserFiles'
  readonly userFileAccessPath = '/userfile'
  readonly userFileThumbAccessPath = '/userfile/thumb'
  readonly userFileThumbNameSuffix = '_tb'
  readonly thumbFileExt = '.webp'
  readonly userFileNoThumbExt: string[] = []

  private get baseDir() {
    return dataPath(this.userFileBaseDir)
  }
  private getBaseDir() {
    const dir = this.baseDir
    ensureDir(dir)
    return dir
  }
  private getTargetSubdirName(fileName: string): string {
    const noExt = path.parse(fileName).name
    return noExt.length >= 2 ? noExt.slice(0, 2) : '-'
  }
  private getTargetSubdir(fileName: string): string {
    const dir = path.join(this.baseDir, this.getTargetSubdirName(fileName))
    ensureDir(dir)
    return dir
  }
  private getThumbName(originalName: string): string {
    const noExt = path.parse(originalName).name
    return noExt + this.userFileThumbNameSuffix + this.thumbFileExt
  }

  Write(originalBytes: Uint8Array, originalName: string, thumbBytes: Uint8Array | null): { storeName: string; size: number } {
    const ext = path.extname(originalName).toLowerCase()
    if (!ext) throw new RqEx('文件必须有后缀名')
    const baseDir = this.getBaseDir()
    const tempPath = path.join(baseDir, `${Math.random().toString(36).slice(2)}${Date.now()}.tmp`)
    try {
      fs.writeFileSync(tempPath, originalBytes)
      const md5 = md5Hex(new Uint8Array(fs.readFileSync(tempPath)))
      const finalName = md5 + ext
      const finalDir = this.getTargetSubdir(md5)
      const finalPath = path.join(finalDir, finalName)
      if (thumbBytes && !this.userFileNoThumbExt.includes(ext)) {
        const thumbName = this.getThumbName(finalName)
        const thumbPath = path.join(finalDir, thumbName)
        if (!fs.existsSync(thumbPath)) fs.writeFileSync(thumbPath, thumbBytes)
      }
      if (fs.existsSync(finalPath)) fs.rmSync(tempPath, { force: true })
      else fs.renameSync(tempPath, finalPath)
      const st = fs.statSync(finalPath)
      return { storeName: finalName, size: st.size }
    } catch (e: any) {
      const msg = e?.message ?? String(e)
      throw new RqEx(msg.includes('图片') ? msg : `图片：${msg}`)
    } finally {
      try { if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true }) } catch { /* ignore */ }
    }
  }

  GetPhysicalPath(storeName: string): string {
    return path.join(this.getTargetSubdir(storeName), storeName)
  }

  DeletePhysical(storeName: string) {
    try {
      const subdir = this.getTargetSubdir(storeName)
      const p = path.join(subdir, storeName)
      if (fs.existsSync(p)) fs.rmSync(p, { force: true })
      const thumbPath = path.join(subdir, this.getThumbName(storeName))
      if (fs.existsSync(thumbPath)) fs.rmSync(thumbPath, { force: true })
    } catch { /* ignore */ }
  }

  GetUrl(storeName: string | null | undefined, thumb: boolean): string | null {
    if (storeName == null) return null
    const ext = path.extname(storeName)
    if (!ext || this.userFileNoThumbExt.includes(ext)) thumb = false
    let targetFileName: string | null = null
    if (thumb) {
      const thumbName = this.getThumbName(storeName)
      const dir = path.join(this.baseDir, this.getTargetSubdirName(storeName))
      if (fs.existsSync(path.join(dir, thumbName))) targetFileName = thumbName
    }
    targetFileName ??= storeName
    const subdirName = this.getTargetSubdirName(storeName)
    return [this.userFileAccessPath, subdirName, targetFileName].join('/')
  }
}

// ---------------- ClientAppService ----------------
export class ClientAppService {
  readonly baseDir = 'Data/ClientApp'
  readonly infoFileName = 'clientArtifacts.json'
  readonly statsFileName = 'clientDownloadStats.json'

  private get baseAbs() {
    return dataPath(this.baseDir)
  }
  private infoPath() { return path.join(this.baseAbs, this.infoFileName) }
  private statsPath() { return path.join(this.baseAbs, this.statsFileName) }

  GetInfos(): ClientArtifactInfo[] {
    return this.readJson<ClientArtifactInfo[]>(this.infoPath()) ?? []
  }
  GetLatest(type: string): ClientArtifactInfo | null {
    const list = this.GetInfos().filter(x => x.type === type)
    if (list.length === 0) return null
    let best = list[0]
    for (const x of list) {
      if (new Date(x.updatedAt).getTime() > new Date(best.updatedAt).getTime()) best = x
    }
    return best
  }
  GetStats(): Record<string, number> {
    return this.readJson<Record<string, number>>(this.statsPath()) ?? {}
  }
  RecordDownload(type: string) {
    // 单实例同步即可
    const stats = this.GetStats()
    stats[type] = (stats[type] ?? 0) + 1
    try {
      ensureDir(this.baseAbs)
      fs.writeFileSync(this.statsPath(), JSON.stringify(stats, null, 2))
    } catch { /* ignore */ }
  }
  GetPhysicalPath(fileName: string): string {
    return path.join(this.baseAbs, fileName)
  }
  private readJson<T>(p: string): T | null {
    if (!fs.existsSync(p)) return null
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8')) as T
    } catch {
      return null
    }
  }
}

export const saveBackupFileService = new SaveBackupFileService()
export const saveMiniatureFileService = new SaveMiniatureFileService()
export const saveSvgFileService = new SaveSvgFileService()
export const userFileService = new UserFileService()
export const clientAppService = new ClientAppService()
