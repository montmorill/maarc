import { booleanField, objectField } from './helpers'

/** 颜色库本地配置中可映射为普通表单的字段（ColorPalette.vue 仍使用自定义 Switch） */
export const paletteLocalConfigSchema = objectField({
    strictMode: booleanField('严格模式', {
        default: false,
    }),
    subnameMode: booleanField('使用副名', {
        default: false,
    }),
})
