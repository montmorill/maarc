export const DiffConsts = {
  oldPropertyName: 'old',
  newPropertyName: 'new',
  keyPropertyName: 'id',
  addPropertyName: 'add',
  removePropertyName: 'remove',
  replacePropertyName: 'replace',
  sequencePropertyName: 'sequence',
} as const

export class DiffException extends Error {
  path: string
  constructor(message: string, path: string[] = []) {
    super(message)
    this.path = path.length > 0 ? path.join('/') : '<root>'
  }
  toString() {
    return `Diff异常发生于[${this.path}]: ${super.toString()}`
  }
}

export interface ArrayConfig {
  TargetPath: string[]
}

export interface KeyedArrayConfig extends ArrayConfig {
  CareAboutOrder: boolean
}

export interface LongArrayConfig extends ArrayConfig {
  EqualityMarkSelector: (el: any) => string
}

export class DiffOptions {
  KeyedArrayConfigs?: KeyedArrayConfig[]
  LongArrayConfigs?: LongArrayConfig[]

  IsKeyedArrayConfig(path: string[]): KeyedArrayConfig | undefined {
    return this.KeyedArrayConfigs?.find(config => isPathSame(config.TargetPath, path))
  }
  IsLongArrayConfig(path: string[]): LongArrayConfig | undefined {
    return this.LongArrayConfigs?.find(config => isPathSame(config.TargetPath, path))
  }
}

function isPathSame(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

type JsonValue = any

function isObject(v: any): v is Record<string, JsonValue> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function jsonKind(v: any): string {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (typeof v === 'object') return 'object'
  if (typeof v === 'string') return 'string'
  if (typeof v === 'number') return 'number'
  if (typeof v === 'boolean') return 'bool'
  return 'undefined'
}

function cloneJson(v: JsonValue): JsonValue {
  if (v === undefined) return undefined
  if (v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(cloneJson)
  const out: Record<string, JsonValue> = {}
  for (const k of Object.keys(v)) out[k] = cloneJson(v[k])
  return out
}

function deepEquals(a: any, b: any): boolean {
  const ka = jsonKind(a)
  if (ka !== jsonKind(b)) return false
  if (ka === 'object') {
    const ak = Object.keys(a)
    const bk = Object.keys(b)
    if (ak.length !== bk.length) return false
    for (const k of ak) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false
      if (!deepEquals(a[k], b[k])) return false
    }
    return true
  }
  if (ka === 'array') {
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (!deepEquals(a[i], b[i])) return false
    return true
  }
  if (ka === 'number') return a === b
  return a === b
}

function createOldNewNode(oldNode: JsonValue, newNode: JsonValue): Record<string, JsonValue> {
  const node: Record<string, JsonValue> = {}
  if (oldNode !== undefined && oldNode !== null) node[DiffConsts.oldPropertyName] = cloneJson(oldNode)
  if (newNode !== undefined && newNode !== null) node[DiffConsts.newPropertyName] = cloneJson(newNode)
  return node
}

function writeOldNewNode(oldNode: JsonValue, newNode: JsonValue, path: string[], writeTo: Record<string, JsonValue>) {
  writeTo[path.join('/')] = createOldNewNode(oldNode, newNode)
}

function ensureValidShortArray(arr: any, path: string[], writeTo?: any[]) {
  if (!Array.isArray(arr)) throw new DiffException('必须是数组', path)
  if (arr.length !== 2) throw new DiffException('短数组长度必须为2', path)
  if (typeof arr[0] !== 'number' || typeof arr[1] !== 'number' || !Number.isFinite(arr[0]) || !Number.isFinite(arr[1])) {
    throw new DiffException('短数组元素必须为数字', path)
  }
  if (writeTo) {
    writeTo.push(arr[0], arr[1])
  }
}

function ensureValidArray(arr: any, path: string[], options: DiffOptions) {
  if (!Array.isArray(arr)) throw new DiffException('必须是数组', path)
  const keyed = options.IsKeyedArrayConfig(path)
  const long = options.IsLongArrayConfig(path)
  if (!keyed && !long) {
    try {
      ensureValidShortArray(arr, path)
    } catch {
      throw new DiffException('不在配置中的非短数组', path)
    }
  }
}

function validateJsonRoot(doc: any) {
  if (!isObject(doc)) throw new DiffException('json不是对象', [])
  return doc
}

function diffElement(oldEl: any, newEl: any, options: DiffOptions, path: string[], writeTo: Record<string, JsonValue>) {
  if (jsonKind(oldEl) !== jsonKind(newEl)) {
    if (Array.isArray(oldEl)) ensureValidArray(oldEl, path, options)
    if (Array.isArray(newEl)) ensureValidArray(newEl, path, options)
    writeOldNewNode(oldEl, newEl, path, writeTo)
    return
  }
  if (Array.isArray(oldEl)) {
    diffArray(oldEl, newEl, options, path, writeTo)
  } else if (isObject(oldEl)) {
    diffObject(oldEl, newEl, options, path, writeTo)
  } else {
    if (!deepEquals(oldEl, newEl)) writeOldNewNode(oldEl, newEl, path, writeTo)
  }
}

function diffObject(oldObj: Record<string, any>, newObj: Record<string, any>, options: DiffOptions, path: string[], writeTo: Record<string, JsonValue>) {
  if (!isObject(oldObj) || !isObject(newObj)) throw new DiffException('参数不是对象', path)
  for (const propName of Object.keys(oldObj)) {
    const newPath = [...path, propName]
    if (Object.prototype.hasOwnProperty.call(newObj, propName)) {
      diffElement(oldObj[propName], newObj[propName], options, newPath, writeTo)
    } else {
      writeOldNewNode(oldObj[propName], undefined, newPath, writeTo)
    }
  }
  for (const propName of Object.keys(newObj)) {
    if (!Object.prototype.hasOwnProperty.call(oldObj, propName)) {
      const newPath = [...path, propName]
      writeOldNewNode(undefined, newObj[propName], newPath, writeTo)
    }
  }
}

function diffKeyedObjReplace(oldObj: Record<string, any>, newObj: Record<string, any>, key: number): Record<string, any> | null {
  let res: Record<string, any> | null = null
  for (const propName of Object.keys(oldObj)) {
    if (Object.prototype.hasOwnProperty.call(newObj, propName)) {
      if (!deepEquals(oldObj[propName], newObj[propName])) {
        res ??= { [DiffConsts.keyPropertyName]: key }
        res[DiffConsts.oldPropertyName] ??= {}
        if (oldObj[propName] !== null) res[DiffConsts.oldPropertyName][propName] = cloneJson(oldObj[propName])
        res[DiffConsts.newPropertyName] ??= {}
        if (newObj[propName] !== null) res[DiffConsts.newPropertyName][propName] = cloneJson(newObj[propName])
      }
    } else {
      res ??= { [DiffConsts.keyPropertyName]: key }
      res[DiffConsts.oldPropertyName] ??= {}
      if (oldObj[propName] !== null) res[DiffConsts.oldPropertyName][propName] = cloneJson(oldObj[propName])
    }
  }
  for (const propName of Object.keys(newObj)) {
    if (!Object.prototype.hasOwnProperty.call(oldObj, propName)) {
      res ??= { [DiffConsts.keyPropertyName]: key }
      res[DiffConsts.newPropertyName] ??= {}
      if (newObj[propName] !== null) res[DiffConsts.newPropertyName][propName] = cloneJson(newObj[propName])
    }
  }
  return res
}

function getKeyId(el: any): number {
  if (!isObject(el) || !Object.prototype.hasOwnProperty.call(el, DiffConsts.keyPropertyName)) {
    throw new DiffException('缺少id属性', [])
  }
  const id = el[DiffConsts.keyPropertyName]
  if (typeof id !== 'number' || !Number.isInteger(id) || id < -2147483648 || id > 2147483647) {
    throw new DiffException('id属性不是Int32', [])
  }
  return id
}

function diffKeyedArray(oldArr: any[], newArr: any[], config: KeyedArrayConfig, path: string[], writeTo: Record<string, JsonValue>) {
  const newArrDict = new Map<number, any>()
  for (const newEl of newArr) {
    newArrDict.set(getKeyId(newEl), newEl)
  }
  const oldIds = new Set<number>()
  const oldSequence = config.CareAboutOrder ? [] as number[] : null

  const writePathObj = (pathStr: string) => {
    if (!writeTo[pathStr]) writeTo[pathStr] = {}
    return writeTo[pathStr]
  }

  for (const oldEl of oldArr) {
    const id = getKeyId(oldEl)
    oldSequence?.push(id)
    oldIds.add(id)
    if (newArrDict.has(id)) {
      const replaceObj = diffKeyedObjReplace(oldEl, newArrDict.get(id), id)
      if (replaceObj) {
        const target = writePathObj(path.join('/'))
        target[DiffConsts.replacePropertyName] ??= []
        target[DiffConsts.replacePropertyName].push(replaceObj)
      }
    } else {
      const target = writePathObj(path.join('/'))
      target[DiffConsts.removePropertyName] ??= []
      target[DiffConsts.removePropertyName].push(cloneJson(oldEl))
    }
  }
  for (const [key, newValue] of newArrDict) {
    if (!oldIds.has(key)) {
      const target = writePathObj(path.join('/'))
      target[DiffConsts.addPropertyName] ??= []
      target[DiffConsts.addPropertyName].push(cloneJson(newValue))
    }
  }
  if (oldSequence !== null) {
    let sequenceSame = true
    if (newArrDict.size !== oldArr.length) sequenceSame = false
    else {
      let i = 0
      for (const key of newArrDict.keys()) {
        if (key !== oldSequence[i++]) {
          sequenceSame = false
          break
        }
      }
    }
    if (!sequenceSame) {
      const oldSeq = oldSequence.slice()
      const newSeq = [...newArrDict.keys()]
      const target = writePathObj(path.join('/'))
      target[DiffConsts.sequencePropertyName] = createOldNewNode(oldSeq, newSeq)
    }
  }
}

function diffLongArray(oldArr: any[], newArr: any[], config: LongArrayConfig, path: string[], writeTo: Record<string, JsonValue>) {
  const newArrDict = new Map<string, any>()
  for (const newEl of newArr) {
    newArrDict.set(config.EqualityMarkSelector(newEl), newEl)
  }
  const oldMarks = new Set<string>()
  const writePathObj = (pathStr: string) => {
    if (!writeTo[pathStr]) writeTo[pathStr] = {}
    return writeTo[pathStr]
  }
  for (const oldEl of oldArr) {
    const mark = config.EqualityMarkSelector(oldEl)
    oldMarks.add(mark)
    if (newArrDict.has(mark)) {
      const newEl = newArrDict.get(mark)
      if (!deepEquals(oldEl, newEl)) {
        const target = writePathObj(path.join('/'))
        target[DiffConsts.replacePropertyName] ??= []
        target[DiffConsts.replacePropertyName].push(createOldNewNode(oldEl, newEl))
      }
    } else {
      const target = writePathObj(path.join('/'))
      target[DiffConsts.removePropertyName] ??= []
      target[DiffConsts.removePropertyName].push(cloneJson(oldEl))
    }
  }
  for (const [key, newValue] of newArrDict) {
    if (!oldMarks.has(key)) {
      const target = writePathObj(path.join('/'))
      target[DiffConsts.addPropertyName] ??= []
      target[DiffConsts.addPropertyName].push(cloneJson(newValue))
    }
  }
}

function diffArray(oldArr: any[], newArr: any[], options: DiffOptions, path: string[], writeTo: Record<string, JsonValue>) {
  if (!Array.isArray(oldArr) || !Array.isArray(newArr)) throw new DiffException('参数不是数组', path)
  const keyedCfg = options.IsKeyedArrayConfig(path)
  const longCfg = options.IsLongArrayConfig(path)
  if (keyedCfg) diffKeyedArray(oldArr, newArr, keyedCfg, path, writeTo)
  else if (longCfg) diffLongArray(oldArr, newArr, longCfg, path, writeTo)
  else {
    const oldArrNode: number[] = []
    const newArrNode: number[] = []
    ensureValidShortArray(oldArr, path, oldArrNode)
    ensureValidShortArray(newArr, path, newArrNode)
    if (!deepEquals(oldArr, newArr)) writeOldNewNode(oldArrNode, newArrNode, path, writeTo)
  }
}

export const DiffGenerator = {
  /** 解析字符串输入并生成 diff；对应 C# DiffGenerator.Diff(string, string, options) */
  Diff(oldJson: string | Record<string, any>, newJson: string | Record<string, any>, options: DiffOptions): Record<string, JsonValue> {
    const oldDoc = typeof oldJson === 'string' ? parseJsonDoc(oldJson) : validateJsonRoot(oldJson)
    const newDoc = typeof newJson === 'string' ? parseJsonDoc(newJson) : validateJsonRoot(newJson)
    const writeTo: Record<string, JsonValue> = {}
    diffObject(oldDoc, newDoc, options, [], writeTo)
    return writeTo
  },
}

function parseJsonDoc(json: string): any {
  let doc: any
  try {
    doc = JSON.parse(json)
  } catch {
    throw new DiffException('json格式异常', [])
  }
  validateJsonRoot(doc)
  return doc
}

/** 对应 SaveDiffService.CreateOptions */
export function createSaveDiffOptions(): DiffOptions {
  const presetNameMark = (preset: any): string => {
    if (isObject(preset) && Object.prototype.hasOwnProperty.call(preset, 'name')) {
      if (typeof preset.name !== 'string') throw new Error('pinyinConvertPreset的name属性非string')
      return preset.name
    }
    throw new Error('pinyinConvertPreset的name属性缺失')
  }
  const ptLinkEqMark = (link: any): string => {
    if (isObject(link) && Object.prototype.hasOwnProperty.call(link, 'pts')) {
      const pts = link.pts
      if (!Array.isArray(pts) || pts.length !== 2) throw new Error('pointLink的pts属性异常')
      if (typeof pts[0] !== 'number' || typeof pts[1] !== 'number') throw new Error('pointLink的pts属性非number[]')
      return `${pts[0]}-${pts[1]}`
    }
    throw new Error('pointLink的pts属性缺失')
  }
  const options = new DiffOptions()
  options.KeyedArrayConfigs = [
    { TargetPath: ['points'], CareAboutOrder: false },
    { TargetPath: ['lines'], CareAboutOrder: true },
    { TargetPath: ['lineStyles'], CareAboutOrder: true },
    { TargetPath: ['lineGroups'], CareAboutOrder: true },
    { TargetPath: ['textTags'], CareAboutOrder: false },
    { TargetPath: ['textTagIcons'], CareAboutOrder: true },
    { TargetPath: ['patterns'], CareAboutOrder: true },
    { TargetPath: ['styleSlices'], CareAboutOrder: false },
    { TargetPath: ['timeSlices'], CareAboutOrder: false },
    { TargetPath: ['dataSources'], CareAboutOrder: false },
    { TargetPath: ['selectionGroups'], CareAboutOrder: false },
  ]
  options.LongArrayConfigs = [
    { TargetPath: ['pointLinks'], EqualityMarkSelector: ptLinkEqMark },
    { TargetPath: ['config', 'snapRayAngles'], EqualityMarkSelector: x => String(x) },
    { TargetPath: ['config', 'snapRayAnglesForFree'], EqualityMarkSelector: x => String(x) },
    { TargetPath: ['config', 'pinyinConvertPresets'], EqualityMarkSelector: presetNameMark },
  ]
  return options
}
