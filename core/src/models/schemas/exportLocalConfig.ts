import {
    booleanField, numberField, numericTextField, objectField, selectField, stringField,
} from './helpers'

const sideLengthOptions = [256, 512, 1024, 2048].map(size => ({
    value: size,
    label: `${size} 像素`,
}))

const miniCommonFields = {
    sideLength: selectField('边长', sideLengthOptions, {
        default: 256,
    }),
    lineWidth: numberField('线宽', {
        min: 1,
        max: 20,
        step: 1,
        slider: true,
        display: true,
        default: 2,
    }),
}

/** 自定义水印（ExportWatermarkConfig.vue） */
export const exportWatermarkSchema = objectField({
    enabled: booleanField('启用导出', {
        default: false,
    }),
    enabledPreview: booleanField('启用预览', {
        default: false,
    }),
    text: stringField('文字', {
        default: '测试水印',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
    }),
    opacity: numberField('不透明度', {
        min: 0,
        max: 0.5,
        slider: true,
        sliderStep: 0.01,
        numberInput: { min: 0, max: 0.5, step: 0.05 },
        writeAs: 'string',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
        default: 0.1,
    }),
    coverMode: selectField('叠加模式', [
        { value: 'under', label: '底部' },
        { value: 'over', label: '顶部' },
    ], {
        default: 'under',
    }),
    fontSize: numberField('字体大小', {
        min: 50,
        max: 500,
        step: 50,
        slider: true,
        numberInput: { min: 50, max: 500, step: 50 },
        writeAs: 'string',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
        default: 300,
    }),
    xDist: numberField('左右间隔', {
        min: 0,
        max: 1000,
        step: 50,
        slider: true,
        numberInput: { min: 0, max: 1000, step: 50 },
        writeAs: 'string',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
        default: 400,
    }),
    yDist: numberField('上下间隔', {
        min: 0,
        max: 1000,
        step: 50,
        slider: true,
        numberInput: { min: 0, max: 1000, step: 50 },
        writeAs: 'string',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
        default: 300,
    }),
    xOffset: numberField('行偏移量', {
        min: 0,
        max: 1000,
        step: 50,
        slider: true,
        numberInput: { min: 0, max: 1000, step: 50 },
        writeAs: 'string',
        style: { width: '140px', maxWidth: '100%', minWidth: 0, marginLeft: 0, marginRight: 0 },
        default: 400,
    }),
    // 数据模型中存在但当前 UI 尚未提供编辑项
    rotate: numberField('旋转角度', {
        hidden: true,
        default: 0,
    }),
}, { label: '自定义水印' })

/** 略缩图动画（ExportAnimationMiniConfig.vue） */
export const exportAnimationMiniSchema = objectField({
    interval: numberField('间隔 (毫秒)', {
        min: 100,
        max: 3000,
        step: 100,
        default: 800,
    }),
    fileFormat: selectField('文件格式', [
        { value: 'gif', label: 'GIF' },
        { value: 'png', label: 'PNG(不推荐)' },
    ], {
        default: 'gif',
    }),
    hideNotOpened: booleanField('隐藏未开通', {
        default: true,
    }),
    mini: objectField({
        ...miniCommonFields,
    }),
}, { label: '略缩图动画' })

/** 略缩图（ExportMiniConfig.vue） */
export const exportMiniImageSchema = objectField({
    fileFormat: selectField('文件格式', [
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WEBP' },
        { value: 'jpeg', label: 'JPG' },
        { value: 'svg', label: 'SVG' },
    ], {
        default: 'png',
    }),
    timeStr: stringField('导出特定时间点', {
        fullWidth: true,
        lazy: true,
        placeholder: '导出特定时间点',
        default: '',
        help: '可填写：2015（仅年份）\n或：2015-3（年-月）\n或：2015-3-15（年-月-日）',
    }),
    hideNotOpened: booleanField('隐藏未开通', {
        default: false,
    }),
    ...miniCommonFields,
}, { label: '略缩图' })

/** 线路突出强调的本地设置部分（ExportAccentuationConfig.vue） */
export const exportAccentuationSchema = objectField({
    enabledPreview: booleanField('预览', {
        default: true,
    }),
    spread: booleanField('扩展同色目标', {
        default: true,
    }),
    terrain: booleanField('包括地形', {
        default: true,
    }),
}, { label: '线路突出强调' })

export const exportTimeSchema = objectField({
    enabledPreview: booleanField('预览', {
        default: true,
    }),
}, { label: '导出特定时间点' })

export const exportGridSchema = objectField({
    layer: selectField('导出网格线', [
        { value: 'none', label: '关' },
        { value: 'under', label: '底层' },
        { value: 'over', label: '顶层' },
    ], {
        default: 'none',
    }),
    level: selectField('网格等级', [1, 2, 3, 4, 5].map(level => ({
        value: level,
        label: `${level}级`,
    })), {
        default: 3,
    }),
}, { label: '网格' })

export const exportBgRefImageField = booleanField('导出参考图', {
    default: true,
})

export const exportBgRefImageSchema = objectField({
    bgRefImage: exportBgRefImageField,
})

export const exportEtcConfigSchema = objectField({
    bgRefImage: exportBgRefImageField,
    grid: exportGridSchema,
})

/** 导出对话框顶部字段（ExportImage.vue） */
export const exportImageConfigSchema = objectField({
    fileNameStyle: selectField('文件名', [
        { value: 'plain', label: '仅存档名' },
        { value: 'date', label: '日期' },
        { value: 'dateTime', label: '日期时间' },
        { value: 'lineCount', label: '线路站点' },
    ], {
        default: 'lineCount',
    }),
    pixelRestrict: numericTextField('长边像素', {
        default: '',
        placeholder: '参考"已知限制"',
        extra: { inputType: 'number' },
    }),
    pixelRestrictMode: selectField('像素模式', [
        { value: 'max', label: '上限' },
        { value: 'exact', label: '指定' },
    ], {
        default: 'max',
    }),
    fileFormat: selectField('图片格式', [
        { value: 'png', label: 'PNG(不推荐)' },
        { value: 'webp', label: 'WEBP' },
        { value: 'jpeg', label: 'JPG(不推荐)' },
        { value: 'svg', label: 'SVG' },
    ], {
        default: 'webp',
    }),
    fileQuality: numberField('图片质量', {
        min: 0,
        max: 1,
        slider: true,
        sliderStep: 0.01,
        display: { fixed: 2 },
        default: 1,
        when: (_value, _parent, root) => root?.fileFormat !== 'png' && root?.fileFormat !== 'svg',
    }),
    ads: selectField('宣传水印', [
        { value: 'no', label: '无' },
        { value: 'less', label: '简略' },
        { value: 'more', label: '详细' },
    ], {
        default: 'no',
    }),
}, { label: '导出图片设置' })

/** 导出本地配置整体结构描述（便于检视字段/默认值，不直接渲染成单一表单） */
export const exportLocalConfigSchema = objectField({
    fileNameStyle: selectField('文件名', [
        { value: 'plain', label: '仅存档名' },
        { value: 'date', label: '日期' },
        { value: 'dateTime', label: '日期时间' },
        { value: 'lineCount', label: '线路站点' },
    ], { default: 'lineCount' }),
    fileFormat: selectField('图片格式', [
        { value: 'png', label: 'PNG(不推荐)' },
        { value: 'webp', label: 'WEBP' },
        { value: 'jpeg', label: 'JPG(不推荐)' },
        { value: 'svg', label: 'SVG' },
    ], { default: 'webp' }),
    fileQuality: numberField('图片质量', {
        min: 0,
        max: 1,
        slider: true,
        sliderStep: 0.01,
        default: 1,
    }),
    pixelRestrict: numericTextField('长边像素', { default: '' }),
    pixelRestrictMode: selectField('像素模式', [
        { value: 'max', label: '上限' },
        { value: 'exact', label: '指定' },
    ], { default: 'max' }),
    ads: selectField('宣传水印', [
        { value: 'no', label: '无' },
        { value: 'less', label: '简略' },
        { value: 'more', label: '详细' },
    ], { default: 'no' }),
    watermark: exportWatermarkSchema,
    accentuation: exportAccentuationSchema,
    time: exportTimeSchema,
    animationMini: exportAnimationMiniSchema,
    miniImage: exportMiniImageSchema,
    bgRefImage: exportBgRefImageField,
    grid: exportGridSchema,
})
