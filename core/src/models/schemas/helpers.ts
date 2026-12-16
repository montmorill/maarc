import Schema from 'schemastery'

/**
 * Metadata conventions on top of schemastery:
 * - meta.description: field label / object group title / enum option label
 * - meta.role: semantic control role (`textarea`, `color`, `slider`, `numericText`, `select`)
 * - meta.extra: renderer metadata (help, when, group, presets, actions, range extras ...)
 *
 * The schema layer only describes data shape and presentation metadata.
 * Vue components map these semantics to controls; persisted store shapes are untouched.
 */

export type SchemaStyle = Record<string, string | number | undefined>

export type HelpItem = string | {
    text: string
    color?: string
    class?: string
}

export type FieldHelp = HelpItem | HelpItem[]

export type FieldHelpValue = FieldHelp | ((value: any, parent: any, root: any) => FieldHelp | undefined)

export interface FieldPreset {
    label: string
    value: any
    class?: string
}

export interface FieldAction {
    label: string
    name: string
    payload?: any
    class?: string
}

export interface GroupMeta {
    title: string
    help?: FieldHelp
}

export interface NumberInputOptions {
    min?: number
    max?: number
    step?: number
    placeholder?: string
    fallback?: number | null
    nullable?: boolean
}

export interface RangeDisplayOptions {
    fixed?: number
    prefix?: string
    suffix?: string
}

export interface FieldMetaOptions {
    label?: string
    default?: any
    help?: FieldHelpValue
    hidden?: boolean
    disabled?: boolean
    required?: boolean
    when?: (value: any, parent: any, root: any) => boolean
    group?: string | GroupMeta
    fullWidth?: boolean
    placeholder?: string
    presets?: FieldPreset[]
    actions?: FieldAction[]
    style?: SchemaStyle
    inputClass?: string
    role?: string
    roleExtra?: Record<string, any>
    pattern?: RegExp
    min?: number
    max?: number
    extra?: Record<string, any>
}

/** Read the custom renderer metadata object stored in schemastery's `meta.extra`. */
export function getSchemaExtras(schema: Schema): Record<string, any> {
    const extra = (schema.meta as { extra?: unknown }).extra
    return extra && typeof extra === 'object' ? extra as Record<string, any> : {}
}

export function getSchemaExtra(schema: Schema, key: string): any {
    return getSchemaExtras(schema)[key]
}

export function getSchemaLabel(schema: Schema, fallback = ''): string {
    const desc = schema.meta.description
    if (typeof desc === 'string')
        return desc
    if (desc && typeof desc === 'object') {
        for (const value of Object.values(desc)) {
            if (typeof value === 'string')
                return value
        }
    }
    return fallback
}

export function resolveSchemaHelp(schema: Schema, value?: any, parent?: any, root?: any): FieldHelp | undefined {
    const extra = getSchemaExtras(schema)
    const raw = ('help' in extra ? extra.help : schema.meta.comment) as FieldHelpValue | undefined
    if (typeof raw === 'function')
        return raw(value, parent, root)
    return raw
}

export function resolveGroupMeta(schema: Schema): GroupMeta | undefined {
    const raw = getSchemaExtra(schema, 'group')
    if (!raw)
        return undefined
    if (typeof raw === 'string')
        return { title: raw }
    if (typeof raw === 'object' && typeof raw.title === 'string')
        return { title: raw.title, help: raw.help }
    return undefined
}

export function isSchemaFieldVisible(schema: Schema, value: any, parent: any, root: any): boolean {
    if (schema.meta.hidden)
        return false
    const when = getSchemaExtra(schema, 'when')
    if (typeof when === 'function') {
        try {
            return !!when(value, parent, root)
        } catch {
            return true
        }
    }
    return true
}

/**
 * Annotate a schemastery schema without mutating the original instance.
 * Built-in schemastery methods clone via `Schema(schema)`, so we follow the same pattern.
 */
export function applyMeta<S, T>(input: Schema<S, T>, opts: FieldMetaOptions): Schema<S, T> {
    const next = Schema(input as any as Partial<Schema<any>>) as unknown as Schema<S, T>
    const meta: Record<string, any> = { ...next.meta }
    const extra: Record<string, any> = { ...(meta.extra ?? {}), ...(opts.extra ?? {}) }

    if (opts.label !== undefined)
        meta.description = opts.label
    if (opts.default !== undefined)
        meta.default = opts.default
    if (opts.required !== undefined)
        meta.required = opts.required
    if (opts.hidden !== undefined)
        meta.hidden = opts.hidden
    if (opts.disabled !== undefined)
        meta.disabled = opts.disabled
    if (opts.role !== undefined)
        meta.role = opts.role
    if (opts.pattern !== undefined)
        meta.pattern = { source: opts.pattern.source, flags: opts.pattern.flags }
    if (opts.min !== undefined)
        meta.min = opts.min
    if (opts.max !== undefined)
        meta.max = opts.max
    if (opts.roleExtra)
        Object.assign(extra, opts.roleExtra)

    if (opts.help !== undefined)
        extra.help = opts.help
    if (opts.when !== undefined)
        extra.when = opts.when
    if (opts.group !== undefined)
        extra.group = opts.group
    if (opts.fullWidth !== undefined)
        extra.fullWidth = opts.fullWidth
    if (opts.placeholder !== undefined)
        extra.placeholder = opts.placeholder
    if (opts.presets !== undefined)
        extra.presets = opts.presets
    if (opts.actions !== undefined)
        extra.actions = opts.actions
    if (opts.style !== undefined)
        extra.style = opts.style
    if (opts.inputClass !== undefined)
        extra.inputClass = opts.inputClass

    if (Object.keys(extra).length)
        meta.extra = extra
    else
        meta.extra = undefined

    next.meta = meta as Schemastery.Meta<T>
    return next
}

export interface SelectOption<T = any> {
    value: T
    label: string
    disabled?: boolean
}

export function selectField(
    label: string,
    options: readonly SelectOption[],
    opts: Omit<FieldMetaOptions, 'label'> = {}
): Schema {
    const list = options.map(opt => applyMeta(Schema.const(opt.value), {
        label: opt.label,
        ...(opt.disabled ? { disabled: true } : {}),
    }))
    const union = Schema.union(list as any) as Schema
    return applyMeta(union, { ...opts, label })
}

export interface BooleanFieldOptions extends Omit<FieldMetaOptions, 'label' | 'role' | 'style'> {
    style?: 'checkbox' | 'select'
    trueLabel?: string
    falseLabel?: string
}

export function booleanField(label: string, opts: BooleanFieldOptions = {}): Schema<boolean> {
    const { style = 'checkbox', trueLabel = '开启', falseLabel = '关闭', extra, ...rest } = opts
    const nextExtra: Record<string, any> = { ...(extra ?? {}) }
    if (style === 'select') {
        nextExtra.trueLabel = trueLabel
        nextExtra.falseLabel = falseLabel
    }
    return applyMeta(Schema.boolean(), {
        ...rest,
        label,
        role: style === 'select' ? 'select' : undefined,
        extra: nextExtra,
    })
}

export interface StringFieldOptions extends Omit<FieldMetaOptions, 'label' | 'role'> {
    role?: string
    textarea?: boolean
    rows?: number
    inputType?: string
    trim?: boolean
    lazy?: boolean
    spellcheck?: boolean
}

export function stringField(label: string, opts: StringFieldOptions = {}): Schema<string> {
    const { role, textarea, rows, inputType, trim, lazy, spellcheck, extra, ...rest } = opts
    const nextExtra: Record<string, any> = { ...(extra ?? {}) }
    if (textarea && rows !== undefined)
        nextExtra.rows = rows
    if (inputType !== undefined)
        nextExtra.inputType = inputType
    if (trim !== undefined)
        nextExtra.trim = trim
    if (lazy !== undefined)
        nextExtra.lazy = lazy
    if (spellcheck !== undefined)
        nextExtra.spellcheck = spellcheck
    return applyMeta(Schema.string(), {
        ...rest,
        label,
        role: role ?? (textarea ? 'textarea' : undefined),
        extra: nextExtra,
    })
}

/**
 * Numeric-looking free text input whose persisted value may be either string or number.
 * Existing local configs intentionally keep raw input strings (e.g. lineFob / pixelRestrict).
 */
export function numericTextField(label: string, opts: Omit<FieldMetaOptions, 'label' | 'role'> = {}): Schema {
    const { extra, ...rest } = opts
    const union = Schema.union([Schema.number(), Schema.string()]) as Schema
    return applyMeta(union, {
        ...rest,
        label,
        role: 'numericText',
        extra: { ...(extra ?? {}) },
    })
}

export interface NumberFieldOptions extends Omit<FieldMetaOptions, 'label' | 'role'> {
    min?: number
    max?: number
    step?: number
    slider?: boolean
    sliderMin?: number
    sliderMax?: number
    sliderStep?: number
    sliderFallback?: number
    numberInput?: boolean | NumberInputOptions
    display?: boolean | RangeDisplayOptions
    nullable?: boolean
    clamp?: boolean
    writeAs?: 'string' | 'number'
    fallback?: number | null
}

export function numberField(label: string, opts: NumberFieldOptions = {}): Schema<number> {
    const {
        min, max, step, slider, sliderMin, sliderMax, sliderStep,
        sliderFallback, numberInput, display, nullable, clamp, writeAs, fallback,
        extra, ...rest
    } = opts
    let schema = Schema.number()
    if (min !== undefined)
        schema = schema.min(min)
    if (max !== undefined)
        schema = schema.max(max)

    const nextExtra: Record<string, any> = { ...(extra ?? {}) }
    if (step !== undefined)
        nextExtra.step = step
    if (sliderMin !== undefined)
        nextExtra.sliderMin = sliderMin
    if (sliderMax !== undefined)
        nextExtra.sliderMax = sliderMax
    if (sliderStep !== undefined)
        nextExtra.sliderStep = sliderStep
    else if (slider && step !== undefined)
        nextExtra.sliderStep = step
    if (sliderFallback !== undefined)
        nextExtra.sliderFallback = sliderFallback
    if (numberInput !== undefined)
        nextExtra.numberInput = numberInput
    if (display !== undefined)
        nextExtra.display = display
    if (nullable !== undefined)
        nextExtra.nullable = nullable
    if (clamp !== undefined)
        nextExtra.clamp = clamp
    if (writeAs !== undefined)
        nextExtra.writeAs = writeAs
    if (fallback !== undefined)
        nextExtra.fallback = fallback

    return applyMeta(schema, {
        ...rest,
        label,
        role: slider ? 'slider' : undefined,
        extra: nextExtra,
    })
}

export interface ColorFieldOptions extends Omit<FieldMetaOptions, 'label' | 'role'> {
    nullable?: boolean
    unsetLabel?: string
    clearLabel?: string
    unsetValue?: string
}

export function colorField(label: string, opts: ColorFieldOptions = {}): Schema<string> {
    const { nullable, unsetLabel, clearLabel, unsetValue, extra, ...rest } = opts
    const nextExtra: Record<string, any> = { ...(extra ?? {}) }
    if (nullable !== undefined)
        nextExtra.nullable = nullable
    if (unsetLabel !== undefined)
        nextExtra.unsetLabel = unsetLabel
    if (clearLabel !== undefined)
        nextExtra.clearLabel = clearLabel
    if (unsetValue !== undefined)
        nextExtra.unsetValue = unsetValue
    return applyMeta(Schema.string(), {
        ...rest,
        label,
        role: 'color',
        extra: nextExtra,
    })
}

export function objectField(
    dict: Record<string, Schema>,
    opts: Omit<FieldMetaOptions, 'label'> & { label?: string } = {}
): Schema {
    const schema = Schema.object(dict as any) as Schema
    return applyMeta(schema, opts)
}

/** Use schemastery's own validation; input controls call this and can surface the message. */
export function validateSchemaValue(schema: Schema, value: any): string | undefined {
    try {
        schema(value)
        return undefined
    } catch (e) {
        return e instanceof Error ? e.message : String(e)
    }
}

export function getUnionChoices(schema: Schema): Schema[] {
    if (schema.type !== 'union' || !schema.list)
        return []
    return schema.list.filter(item => !item.meta.hidden)
}

export function isConstUnion(schema: Schema): boolean {
    const choices = getUnionChoices(schema)
    return choices.length > 0 && choices.every(item => item.type === 'const')
}
