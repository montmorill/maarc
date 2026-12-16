import { ControlPointSta } from '../save'
import { cvsRenderResolutionRatioLimits, selectionSizeLimits } from '../../app/localConfig/editorLocalConfig'
import {
    booleanField, numberField, numericTextField, objectField, selectField,
} from './helpers'

const editorConfigFields = {
    textTagClickMode: selectField('文本标签点击判定', [
        { value: 'rect', label: '仅矩形' },
        { value: 'anchor', label: '仅原点' },
        { value: 'rectAndAnchor', label: '矩形+原点' },
    ], {
        default: 'rect',
        help: '点击文本标签时的命中判定方式：仅当点击落在标签矩形内、仅当点击足够靠近锚点、或两者任一命中。',
    }),
    lineExtendSta: selectField('线路延长站点类型', [
        { value: undefined, label: '跟随末端' },
        { value: ControlPointSta.plain, label: '固定（控制点）' },
        { value: ControlPointSta.sta, label: '固定（车站点）' },
    ], {
        help: '拖动线路延长手柄形成的站点类型',
    }),
    duplicateNameDistThrs: numericTextField('站名重复距离判定', {
        default: 200,
        placeholder: '0-1000',
        presets: [
            { label: '严格', value: 0 },
            { label: '标准', value: 200 },
            { label: '关闭', value: 99999 },
        ],
        help: '当两个站的距离小于该值时，不会对“站名重复”作出警告，允许“靠近的地铁站与电车站同名”这种设计。',
        style: { width: '100px', maxWidth: '100%', minWidth: 0, textAlign: 'center' },
    }),
    allowMergePtAndTerrain: booleanField('线路点与地形点合并', {
        style: 'select',
        trueLabel: '允许',
        falseLabel: '不允许',
        default: true,
        help: '是否允许普通线路点与地形点在同坐标时自动合并。',
    }),
    ignoreStyleAndSpan: booleanField('无视样式和分段', {
        style: 'select',
        trueLabel: '开启',
        falseLabel: '关闭',
        default: false,
        help: '如果卡顿，可以考虑关闭分段计算+隐藏线路样式，提高渲染效率，导出/预览时再恢复即可',
    }),
    staNameSnapDiagonal: selectField('斜向站名吸附', [
        { value: 'inner', label: '仅启用内侧' },
        { value: 'outer', label: '仅启用外侧' },
        { value: 'both', label: '同时启用' },
    ], {
        default: 'both',
        help: '控制斜向站名吸附的位置：内侧（距离=正交距离）、外侧（距离=正交距离×√2）、或两者同时启用。',
    }),
    gridLabelSize: numberField('网格数字大小', {
        min: 0,
        max: 8,
        step: 0.5,
        slider: true,
        display: true,
        default: 0,
        help: '控制网格线数字标注的相对大小\n（设为0则不显示）',
    }),
}

const performanceConfigFields = {
    cvsRenderResolutionRatio: numberField('画布渲染分辨率', {
        min: cvsRenderResolutionRatioLimits.min,
        max: cvsRenderResolutionRatioLimits.max,
        placeholder: `${cvsRenderResolutionRatioLimits.min}-${cvsRenderResolutionRatioLimits.max}`,
        default: 2,
        presets: [
            { label: '流畅', value: 0.8 },
            { label: '低清', value: 1 },
            { label: '高清', value: 1.5 },
            { label: '超清', value: cvsRenderResolutionRatioLimits.max },
        ],
        help: [
            '可牺牲编辑时的清晰度，换取响应速度（大屏幕设备推荐调小）',
            {
                text: `值越小，渲染像素越少（越糊、但越快），范围 ${cvsRenderResolutionRatioLimits.min}-${cvsRenderResolutionRatioLimits.max}`,
                color: 'var(--md-sys-color-primary)',
            },
        ],
        style: { width: '100px', maxWidth: '100%', minWidth: 0, textAlign: 'center' },
    }),
    lineFob: numericTextField('线路糊弄机制', {
        placeholder: '0.1-10',
        presets: [
            { label: '关闭', value: 0.01 },
            { label: '严格', value: 0.7 },
            { label: '标准', value: 1 },
            { label: '宽松', value: 5 },
        ],
        help: [
            '对于超大地图，此处的“糊弄机制”可以在视角拉远时明显提高编辑器速度，建议使用默认值。可根据需要调整其阈值，设备卡顿的话使用“标准”或“宽松”。',
            '在视角拉远时，直接以直线连接线路点，并省略样式与分段，仅绘制线路本体，以加快响应速度。',
            {
                text: '值越大，线路糊弄机制触发条件越宽松（性能越好、但拐角越明显）',
                color: 'var(--md-sys-color-primary)',
            },
            '设为0或1使用默认值',
        ],
        style: { width: '100px', maxWidth: '100%', minWidth: 0, textAlign: 'center' },
    }),
    staFob: numericTextField('车站糊弄机制', {
        placeholder: '0.1-10',
        presets: [
            { label: '关闭', value: 0.01 },
            { label: '严格', value: 0.7 },
            { label: '标准', value: 1 },
            { label: '宽松', value: 5 },
        ],
        help: [
            '在视角拉远时，车站只绘制填充圆，不描边、不根据分段取色，以加快响应速度。',
            {
                text: '值越大，车站糊弄机制触发条件越宽松（性能越好、但颜色细节越少）',
                color: 'var(--md-sys-color-primary)',
            },
            '设为0或1使用默认值',
        ],
        style: { width: '100px', maxWidth: '100%', minWidth: 0, textAlign: 'center' },
    }),
    staNameFob: numericTextField('站名糊弄机制', {
        placeholder: '0.1-10',
        presets: [
            { label: '关闭', value: 0.01 },
            { label: '严格', value: 0.7 },
            { label: '标准', value: 1 },
            { label: '宽松', value: 5 },
        ],
        help: [
            '在视角拉远时，站名可被渲染为一个尺寸相同的矩形，以加快响应速度。',
            '如果觉得用起来不舒服，可以在这里调整到本设备合适的值。',
            {
                text: '值越大，表示“站名糊弄机制”触发条件越宽松（性能越好、但更难看到字）',
                color: 'var(--md-sys-color-primary)',
            },
            '设为0或1使用默认值',
        ],
        style: { width: '100px', maxWidth: '100%', minWidth: 0, textAlign: 'center' },
    }),
}

const toolBoxSelectionFields = {
    selectionSize: numberField('选区大小', {
        min: selectionSizeLimits.min,
        max: selectionSizeLimits.max,
        step: 0.1,
        slider: true,
        display: true,
        default: 0.8,
    }),
    blankClickBehavior: selectField('点击空白', [
        { value: 'exitAlways', label: '总是退出' },
        { value: 'exitWhenGrouped', label: '选区组时退出' },
        { value: 'none', label: '不退出' },
    ], {
        default: 'exitWhenGrouped',
    }),
    selectionLockedBehavior: selectField('线路锁定状态处理', [
        { value: 'exclude', label: '不添加到选区' },
        { value: 'include', label: '可添加到选区' },
    ], {
        default: 'exclude',
    }),
}

const multiEditSyncFields = {
    multiEditSyncScope: selectField('同步范围', [
        { value: 'never', label: '不同步' },
        { value: 'notGroupOnly', label: '非选区组时同步' },
        { value: 'groupOnly', label: '仅选区组时同步' },
        { value: 'always', label: '总是同步' },
        { value: undefined, label: '未选择' },
    ], {}),
    multiEditSyncValue: selectField('同步方式', [
        { value: 'sameValueOnly', label: '仅值相同时同步' },
        { value: 'always', label: '全部同步' },
    ], {
        default: 'sameValueOnly',
    }),
    multiEditSyncFontScope: selectField('文本标签字体同步范围', [
        { value: 'all', label: '全部同步' },
        { value: 'never', label: '全部不同步' },
        { value: 'sameLine', label: '仅同线路同步' },
        { value: 'sameKind', label: '仅同类同步' },
    ], {
        default: 'sameKind',
    }),
}

const pinyinLocalFields = {
    tabForPinyinConvert: booleanField('tab键使用', {
        default: false,
    }),
    pinyinBatchStaName: selectField('一键转换站名', [
        { value: 'skipExist', label: '转换全部站名(跳过已有)' },
        { value: 'overwrite', label: '转换全部站名(覆盖已有)' },
        { value: 'none', label: '不转换站名' },
    ], {
        default: 'skipExist',
    }),
    pinyinBatchTextTag: selectField('一键转换标签', [
        { value: 'skipExist', label: '转换全部标签(跳过已有)' },
        { value: 'overwrite', label: '转换全部标签(覆盖已有)' },
        { value: 'none', label: '不转换标签' },
    ], {
        default: 'none',
    }),
}

/** 编辑器设置面板使用的字段子集（EditorConfig.vue） */
export const editorConfigSchema = objectField(editorConfigFields)

/** 性能优化面板使用的字段子集（PerformanceConfig.vue） */
export const performanceConfigSchema = objectField(performanceConfigFields)

/** 编辑器本地配置完整可渲染字段（不含 multiEditSyncKeys / gradientRangeMemory 等自定义结构） */
export const editorLocalConfigSchema = objectField({
    ...editorConfigFields,
    ...performanceConfigFields,
    ...toolBoxSelectionFields,
    ...multiEditSyncFields,
    ...pinyinLocalFields,
})

export const toolBoxSelectionConfigSchema = objectField(toolBoxSelectionFields)
export const multiEditSyncConfigSchema = objectField(multiEditSyncFields)
export const pinyinLocalConfigSchema = objectField(pinyinLocalFields)
