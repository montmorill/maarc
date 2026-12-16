import { PinyinCaseType, PinyinUStyle, PinyinVariantType } from '../../components/composables/pinyinConverter'
import { configDefault } from '../stores/configStore'
import {
    booleanField, colorField, numberField, objectField, selectField, stringField,
    type FieldAction,
} from './helpers'

function carpetResetAction(target: 'line' | 'tag', field: 'carpet' | 'carpetWidth' | 'carpetOpacity'): FieldAction {
    return {
        label: '全部恢复跟随全局',
        name: 'carpetReset',
        payload: { target, field },
        class: 'lite confirm',
    }
}

/** 颜色设置（ColorsConfig.vue） */
export const colorsConfigSchema = objectField({
    bgColor: colorField('背景', {
        default: configDefault.bgColor,
    }),
    staNameColor: colorField('主站名', {
        default: configDefault.staNameColor,
    }),
    staNameSubColor: colorField('副站名', {
        default: configDefault.staNameSubColor,
    }),
    ptStaFillColor: colorField('站点填充', {
        default: configDefault.ptStaFillColor,
    }),
})

/** 白边设置（CarpetConfig.vue） */
export const carpetConfigSchema = objectField({
    lineCarpet: booleanField('开关', {
        group: '线路白边',
        style: 'select',
        trueLabel: '开启',
        falseLabel: '关闭',
        default: configDefault.lineCarpet,
        help: '线路底层白边的默认开关\n线路可另外单独设置',
        actions: [carpetResetAction('line', 'carpet')],
    }),
    lineCarpetWiden: numberField('宽度', {
        group: '线路白边',
        min: 0,
        max: 30,
        step: 1,
        slider: true,
        numberInput: { min: 0, max: 30, step: 1, fallback: configDefault.lineCarpetWiden },
        default: configDefault.lineCarpetWiden,
        help: '线路白边在线宽基础上\n额外加宽的像素值',
        actions: [carpetResetAction('line', 'carpetWidth')],
    }),
    lineCarpetOpacity: numberField('不透明度', {
        group: '线路白边',
        min: 0,
        max: 1,
        slider: true,
        sliderStep: 0.1,
        numberInput: { min: 0, max: 1, step: 0.05, fallback: configDefault.lineCarpetOpacity },
        default: configDefault.lineCarpetOpacity,
        actions: [carpetResetAction('line', 'carpetOpacity')],
    }),
    textTagCarpet: booleanField('开关', {
        group: '标签白边',
        style: 'select',
        trueLabel: '开启',
        falseLabel: '关闭',
        default: configDefault.textTagCarpet,
        help: '标签底层白边的默认开关\n标签可另外单独设置',
        actions: [carpetResetAction('tag', 'carpet')],
    }),
    textTagCarpetWidth: numberField('宽度倍率', {
        group: '标签白边',
        min: 0,
        max: 2,
        slider: true,
        sliderStep: 0.1,
        numberInput: { min: 0, max: 2, step: 0.1, fallback: configDefault.textTagCarpetWidth },
        default: configDefault.textTagCarpetWidth,
        help: '标签白边默认宽度\n的倍率',
        actions: [carpetResetAction('tag', 'carpetWidth')],
    }),
    textTagCarpetOpacity: numberField('不透明度', {
        group: '标签白边',
        min: 0,
        max: 1,
        slider: true,
        sliderStep: 0.1,
        numberInput: { min: 0, max: 1, step: 0.05, fallback: configDefault.textTagCarpetOpacity },
        default: configDefault.textTagCarpetOpacity,
        help: '叠乘在标签自身\n不透明度之上',
        actions: [carpetResetAction('tag', 'carpetOpacity')],
    }),
    staNameCarpet: objectField({
        width: numberField('宽度倍率', {
            min: 0,
            slider: true,
            sliderMax: 2,
            sliderStep: 0.25,
            sliderFallback: 1,
            nullable: true,
            numberInput: { min: 0, step: 0.1, placeholder: '1', nullable: true },
        }),
        opacity: numberField('不透明度', {
            min: 0,
            max: 1,
            slider: true,
            sliderStep: 0.1,
            sliderFallback: 0.8,
            nullable: true,
            numberInput: { min: 0, max: 1, step: 0.05, placeholder: '0.8', nullable: true },
        }),
        color: colorField('颜色', {
            nullable: true,
            unsetLabel: '自定义',
            clearLabel: '恢复（跟随背景）',
            unsetValue: '#ffffff',
        }),
    }, { label: '站名白边' }),
})

const textTagSizeField = (label: string, fallback: number) => numberField(label, {
    min: 0.1,
    max: 20,
    slider: true,
    sliderMin: 0.5,
    sliderMax: 5,
    sliderStep: 0.25,
    numberInput: { min: 0.1, max: 20, step: 0.1, fallback },
    fallback,
})

/** 文本标签全局倍率（TextTagConfig.vue） */
export const textTagConfigSchema = objectField({
    textTagPlain: objectField({
        fontSize: textTagSizeField('主文字大小', 1),
        subFontSize: textTagSizeField('副文字大小', 1),
    }, { label: '一般标签' }),
    textTagForLine: objectField({
        fontSize: textTagSizeField('主文字大小', 1),
        subFontSize: textTagSizeField('副文字大小', 1),
        padding: numberField('边距', {
            min: 0,
            max: 20,
            slider: true,
            sliderMin: 0.5,
            sliderMax: 5,
            sliderStep: 0.25,
            numberInput: { min: 0, max: 20, step: 0.25, fallback: 1 },
            fallback: 1,
        }),
        edgeAnchorOutsidePadding: booleanField('边缘锚点设为边距外侧'),
        anchorX: selectField('横向锚点', [
            { value: 1, label: '左侧' },
            { value: undefined, label: '中心' },
            { value: -1, label: '右侧' },
        ], {
            help: '可能需要重新定位',
        }),
        anchorY: selectField('纵向锚点', [
            { value: 1, label: '顶部' },
            { value: undefined, label: '中心' },
            { value: -1, label: '底部' },
        ], {
            help: '可能需要重新定位',
        }),
        textAlign: selectField('文字对齐', [
            { value: undefined, label: '跟随横向锚点' },
            { value: 1, label: '靠左' },
            { value: 0, label: '居中' },
            { value: -1, label: '靠右' },
        ]),
        width: numberField('宽度', {
            min: 0,
            max: 2000,
            slider: true,
            sliderMin: 0,
            sliderMax: 300,
            sliderStep: 5,
            numberInput: { min: 0, max: 2000, step: 1, fallback: 0 },
            fallback: 0,
            help: '如果短于指定宽度\n将会向锚点对侧拉长\n设为0将其关闭',
        }),
    }, { label: '线路名标签' }),
    textTagForLineDropCap: booleanField('数字放大', {
        style: 'select',
        trueLabel: '开启',
        falseLabel: '关闭',
        default: configDefault.textTagForLineDropCap,
        help: '将会无视文字对齐',
    }),
    textTagForLineDropCapDetect: selectField('检测方式', [
        { value: 'classic', label: '经典检测' },
        { value: 'loose', label: '宽松检测' },
    ], {
        default: configDefault.textTagForLineDropCapDetect,
        when: (_value, parent) => !!parent?.textTagForLineDropCap,
        help: value => value === 'loose'
            ? '“M1某某线”的M将被放大'
            : '“A1号线”的A1将被放大',
    }),
    textTagForTerrain: objectField({
        fontSize: textTagSizeField('主文字大小', 1),
        subFontSize: textTagSizeField('副文字大小', 1),
    }, { label: '地形名标签' }),
})

/** 拼音转换设置（PinyinConvertFields.vue，同时用于存档默认与预设） */
export const pinyinConvertSchema = objectField({
    caseType: selectField('大小写', [
        { value: PinyinCaseType.Pascal, label: '每字首字母大写' },
        { value: PinyinCaseType.FirstUpper, label: '整体首字母大写' },
        { value: PinyinCaseType.WordsFirstUpper, label: '每词首字母大写' },
        { value: PinyinCaseType.AllUpper, label: '全大写' },
        { value: PinyinCaseType.AllLower, label: '全小写' },
    ]),
    variantType: selectField('方言', [
        { value: PinyinVariantType.Mandarin, label: '普通话' },
        { value: PinyinVariantType.Cantonese, label: '广东话' },
    ]),
    spaceBetweenChars: booleanField('字间\n空格'),
    spaceBetweenMixed: booleanField('中英\n空格'),
    uStyle: selectField('绿', [
        { value: undefined, label: '默认' },
        { value: PinyinUStyle.U, label: 'lu' },
        { value: PinyinUStyle.Umlaut, label: 'lü' },
        { value: PinyinUStyle.V, label: 'lv' },
    ]),
    ueStyle: selectField('略', [
        { value: undefined, label: '默认' },
        { value: PinyinUStyle.U, label: 'lue' },
        { value: PinyinUStyle.Umlaut, label: 'lüe' },
        { value: PinyinUStyle.V, label: 'lve' },
    ]),
    rules: stringField('自定义\n规则', {
        textarea: true,
        style: { width: '180px', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box', height: '180px' },
    }),
})

/** 自由区间方向（FreeSegmentConfig.vue 的简单枚举部分） */
export const freeSegmentConfigSchema = objectField({
    freePtClusterMode: selectField('自由点车站团生成', [
        { value: 'loose', label: '宽松' },
        { value: 'strict', label: '严格' },
        { value: 'off', label: '关闭' },
    ], {
        default: configDefault.freePtClusterMode,
        help: [
            '控制自由点如何参与车站团生成。',
            '宽松：默认设置',
            '严格：仅吸附点位上',
            '关闭：自由点不参与车站团生成，以便完全手动控制连接',
        ],
    }),
})

/** 线路延长手柄长度（EtcConfig.vue） */
export const etcConfigSchema = objectField({
    lineExtensionHandleLengthVert: stringField('正', {
        group: '线路延长手柄长度',
        default: configDefault.lineExtensionHandleLengthVert,
        style: { width: '80px', maxWidth: '100%', minWidth: 0 },
    }),
    lineExtensionHandleLengthInc: stringField('斜', {
        group: '线路延长手柄长度',
        default: configDefault.lineExtensionHandleLengthInc,
        style: { width: '80px', maxWidth: '100%', minWidth: 0 },
        help: '可填固定值，例如 200\n可填倍率，例如 *1.5\n斜着的填写例如^200，则识别为直角边为200的等腰直角三角形的斜边',
    }),
})
