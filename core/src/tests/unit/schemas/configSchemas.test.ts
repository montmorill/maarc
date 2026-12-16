import { describe, expect, it } from 'vitest'
import {
    booleanField, getSchemaExtras, getSchemaLabel, getUnionChoices, numberField, selectField,
    validateSchemaValue,
} from '@maarc/core/models/schemas'
import {
    carpetConfigSchema, colorsConfigSchema, etcConfigSchema, freeSegmentConfigSchema,
    pinyinConvertSchema, textTagConfigSchema,
} from '@maarc/core/models/schemas/saveConfig'
import {
    editorConfigSchema, editorLocalConfigSchema, performanceConfigSchema,
} from '@maarc/core/models/schemas/editorLocalConfig'
import {
    exportAccentuationSchema, exportAnimationMiniSchema, exportImageConfigSchema,
    exportLocalConfigSchema, exportMiniImageSchema, exportWatermarkSchema,
} from '@maarc/core/models/schemas/exportLocalConfig'
import { configDefault } from '@maarc/core/models/stores/configStore'
import { cvsRenderResolutionRatioLimits } from '@maarc/core/app/localConfig/editorLocalConfig'
import { ControlPointSta } from '@maarc/core/models/save'

describe('schema helpers', () => {
    it('builds enum select options with labels and supports undefined values', () => {
        const schema = selectField('测试', [
            { value: 1, label: '一' },
            { value: undefined, label: '空' },
        ], { default: 1 })
        expect(getSchemaLabel(schema)).toBe('测试')
        expect(schema.meta.default).toBe(1)
        const choices = getUnionChoices(schema)
        expect(choices.map(item => item.value)).toEqual([1, undefined])
        expect(choices.map(item => getSchemaLabel(item))).toEqual(['一', '空'])
    })

    it('validates number ranges, string patterns and primitive types via schemastery', () => {
        const number = numberField('数值', { min: 0, max: 10 })
        expect(validateSchemaValue(number, 5)).toBeUndefined()
        expect(validateSchemaValue(number, 11)).toContain('<= 10')
        expect(validateSchemaValue(number, -1)).toContain('>= 0')

        const text = selectField('文本', [{ value: 'a', label: 'A' }])
        expect(validateSchemaValue(text, 'a')).toBeUndefined()
        expect(validateSchemaValue(text, 'b')).toBeDefined()

        const bool = booleanField('开关')
        expect(validateSchemaValue(bool, true)).toBeUndefined()
        expect(validateSchemaValue(bool, 'true')).toContain('expected boolean')
    })
})

describe('editorLocalConfig schemas', () => {
    it('covers editor and performance panels with defaults/metadata', () => {
        expect(editorConfigSchema.type).toBe('object')
        expect(performanceConfigSchema.type).toBe('object')
        expect(editorLocalConfigSchema.dict).toHaveProperty('gridLabelSize')

        const distance = editorConfigSchema.dict!.duplicateNameDistThrs
        expect(getSchemaLabel(distance)).toBe('站名重复距离判定')
        expect(distance.meta.default).toBe(200)
        expect(getSchemaExtras(distance).placeholder).toBe('0-1000')
        expect(getSchemaExtras(distance).presets.map((p: any) => p.value)).toEqual([0, 200, 99999])

        const lineExtend = editorConfigSchema.dict!.lineExtendSta
        expect(getUnionChoices(lineExtend).map(item => item.value)).toEqual([
            undefined, ControlPointSta.plain, ControlPointSta.sta,
        ])

        const grid = editorConfigSchema.dict!.gridLabelSize
        expect(grid.meta.min).toBe(0)
        expect(grid.meta.max).toBe(8)
        expect(getSchemaExtras(grid).sliderStep).toBe(0.5)

        const ratio = performanceConfigSchema.dict!.cvsRenderResolutionRatio
        expect(ratio.meta.min).toBe(cvsRenderResolutionRatioLimits.min)
        expect(ratio.meta.max).toBe(cvsRenderResolutionRatioLimits.max)
        expect(ratio.meta.default).toBe(2)
        expect(getSchemaExtras(ratio).presets.map((p: any) => p.label)).toEqual(['流畅', '低清', '高清', '超清'])
    })
})

describe('save config schemas', () => {
    it('preserves defaults and labels for migrated panels', () => {
        expect(colorsConfigSchema.dict!.bgColor.meta.default).toBe(configDefault.bgColor)
        expect(getSchemaLabel(colorsConfigSchema.dict!.staNameColor)).toBe('主站名')

        const carpet = carpetConfigSchema.dict!
        expect(carpet.lineCarpetWiden.meta.default).toBe(configDefault.lineCarpetWiden)
        expect(getSchemaExtras(carpet.lineCarpetWiden).group).toBe('线路白边')
        expect(getSchemaExtras(carpet.lineCarpetWiden).actions[0].label).toBe('全部恢复跟随全局')
        expect(carpet.staNameCarpet.type).toBe('object')
        expect(getSchemaLabel(carpet.staNameCarpet)).toBe('站名白边')

        const textTag = textTagConfigSchema.dict!
        expect(getSchemaLabel(textTag.textTagPlain)).toBe('一般标签')
        expect(textTag.textTagForLineDropCap.meta.default).toBe(configDefault.textTagForLineDropCap)
        const detect = textTag.textTagForLineDropCapDetect
        expect(getSchemaExtras(detect).when(undefined, { textTagForLineDropCap: true })).toBe(true)
        expect(getSchemaExtras(detect).when(undefined, { textTagForLineDropCap: false })).toBe(false)

        const pinyin = pinyinConvertSchema.dict!
        expect(getUnionChoices(pinyin.variantType).map(item => getSchemaLabel(item))).toEqual(['普通话', '广东话'])
        expect(getSchemaExtras(pinyin.rules).rows).toBeUndefined()
        expect(pinyin.rules.meta.role).toBe('textarea')

        expect(freeSegmentConfigSchema.dict!.freePtClusterMode.meta.default).toBe(configDefault.freePtClusterMode)
        expect(etcConfigSchema.dict!.lineExtensionHandleLengthVert.meta.default).toBe(configDefault.lineExtensionHandleLengthVert)
    })
})

describe('exportLocalConfig schemas', () => {
    it('describes export panels without changing persisted shape assumptions', () => {
        expect(exportLocalConfigSchema.dict).toHaveProperty('watermark')
        expect(exportLocalConfigSchema.dict).toHaveProperty('animationMini')

        const watermark = exportWatermarkSchema.dict!
        expect(watermark.xDist.meta.min).toBe(0)
        expect(watermark.xDist.meta.max).toBe(1000)
        expect(getSchemaExtras(watermark.xDist).writeAs).toBe('string')
        expect(getSchemaExtras(watermark.opacity).sliderStep).toBe(0.01)

        const animation = exportAnimationMiniSchema.dict!
        expect(animation.mini.type).toBe('object')
        expect(getUnionChoices(animation.mini.dict!.sideLength).map(item => item.value)).toEqual([256, 512, 1024, 2048])

        const mini = exportMiniImageSchema.dict!
        expect(getSchemaExtras(mini.timeStr).fullWidth).toBe(true)
        expect(getSchemaExtras(mini.timeStr).lazy).toBe(true)

        const accentuation = exportAccentuationSchema.dict!
        expect(accentuation.enabledPreview.meta.default).toBe(true)

        const top = exportImageConfigSchema.dict!
        const fileQuality = top.fileQuality
        expect(getSchemaExtras(fileQuality).when(1, {}, { fileFormat: 'png' })).toBe(false)
        expect(getSchemaExtras(fileQuality).when(1, {}, { fileFormat: 'webp' })).toBe(true)
    })
})
