<script lang="ts" setup>
import { computed, inject, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import { AuColorPicker } from '@aurouscia/au-color-picker'
import type Schema from 'schemastery'
import {
    getSchemaExtra, getSchemaExtras, getSchemaLabel, getUnionChoices,
    isConstUnion, isSchemaFieldVisible, resolveGroupMeta, resolveSchemaHelp,
    validateSchemaValue,
    type FieldAction, type FieldHelp, type FieldPreset,
    type NumberInputOptions, type RangeDisplayOptions,
} from '@maarc/core/models/schemas'
import { schemaFormContextKey, type ColorPickerHandle } from './schemaFormContext'

defineOptions({ name: 'SchemaConfigNode' })

type PathSegment = string | number

interface ChangePayload {
    path: PathSegment[]
    key: string
    value: any
    schema: Schema
}

interface CommitPayload extends ChangePayload {}

interface ActionPayload extends FieldAction {
    path: PathSegment[]
    key: string
}

interface NormalizedHelpItem {
    text: string
    color?: string
    class?: string
}

interface NodeSegment {
    group?: { title?: string; help?: FieldHelp }
    groupHelp: NormalizedHelpItem[]
    entries: { key: string; schema: Schema }[]
}

const props = withDefaults(defineProps<{
    schema: Schema
    root: any
    path?: PathSegment[]
    rootMode?: boolean
}>(), {
    path: () => [],
    rootMode: false,
})

const emit = defineEmits<{
    (e: 'change', payload: ChangePayload): void
    (e: 'commit', payload: CommitPayload): void
    (e: 'action', payload: ActionPayload): void
}>()

function getAt(root: any, path: PathSegment[]): any {
    let current = root
    for (const segment of path) {
        if (current == null)
            return undefined
        current = current[segment]
    }
    return current
}

function setAt(root: any, path: PathSegment[], value: any) {
    if (!path.length)
        return
    let current = root
    for (let i = 0; i < path.length - 1; i++) {
        const segment = path[i]
        if (current[segment] == null || typeof current[segment] !== 'object')
            current[segment] = {}
        current = current[segment]
    }
    current[path[path.length - 1]] = value
}

function normalizeHelp(help?: FieldHelp): NormalizedHelpItem[] {
    if (!help)
        return []
    const raw = Array.isArray(help) ? help : [help]
    const result: NormalizedHelpItem[] = []
    for (const item of raw) {
        if (typeof item === 'string') {
            for (const line of item.split('\n')) {
                if (line.length)
                    result.push({ text: line })
            }
        } else if (item) {
            for (const line of item.text.split('\n')) {
                if (line.length)
                    result.push({ text: line, color: item.color, class: item.class })
            }
        }
    }
    return result
}

const currentValue = computed(() => getAt(props.root, props.path))
// Undefined/null values display the schema default without writing it back to the model.
const effectiveValue = computed(() => {
    const value = currentValue.value
    return value === undefined || value === null ? props.schema.meta.default : value
})
const parentValue = computed(() => getAt(props.root, props.path.slice(0, -1)))
const fieldKey = computed(() => String(props.path[props.path.length - 1] ?? ''))
const visible = computed(() =>
    isSchemaFieldVisible(props.schema, currentValue.value, parentValue.value, props.root))

// ---------- object / group rendering ----------

const isObjectSchema = computed(() => props.schema.type === 'object')

const objectLabel = computed(() =>
    props.rootMode ? '' : getSchemaLabel(props.schema))

const objectHelp = computed<NormalizedHelpItem[]>(() =>
    props.rootMode
        ? []
        : normalizeHelp(resolveSchemaHelp(props.schema, currentValue.value, parentValue.value, props.root)))

const segments = computed<NodeSegment[]>(() => {
    const dict = props.schema.dict
    if (!dict)
        return []
    const result: NodeSegment[] = []
    let current: NodeSegment | undefined
    let lastGroupTitle: string | undefined
    for (const [key, child] of Object.entries(dict)) {
        if (child.meta.hidden)
            continue
        const group = resolveGroupMeta(child)
        const groupTitle = group?.title
        if (!current || groupTitle !== lastGroupTitle) {
            current = {
                group,
                groupHelp: normalizeHelp(group?.help),
                entries: [],
            }
            result.push(current)
            lastGroupTitle = groupTitle
        }
        current.entries.push({ key, schema: child })
    }
    return result
})

// ---------- primitive rendering ----------

type ControlKind =
    | 'checkbox'
    | 'booleanSelect'
    | 'select'
    | 'text'
    | 'numericText'
    | 'textarea'
    | 'color'
    | 'slider'
    | 'number'
    | 'unsupported'

const extras = computed(() => getSchemaExtras(props.schema))
const role = computed(() => props.schema.meta.role)
const label = computed(() => getSchemaLabel(props.schema, fieldKey.value))
const helpItems = computed(() => normalizeHelp(
    resolveSchemaHelp(props.schema, currentValue.value, parentValue.value, props.root)))
const placeholder = computed(() => extras.value.placeholder as string | undefined)
const inputStyle = computed<CSSProperties | undefined>(() => extras.value.style as CSSProperties | undefined)
const inputClass = computed(() => extras.value.inputClass as string | undefined)
const fullWidth = computed(() => extras.value.fullWidth === true)
const presets = computed<FieldPreset[]>(() =>
    Array.isArray(extras.value.presets) ? extras.value.presets : [])
const actions = computed<FieldAction[]>(() =>
    Array.isArray(extras.value.actions) ? extras.value.actions : [])
const controlKind = computed<ControlKind>(() => {
    const schema = props.schema
    const currentRole = role.value
    if (schema.type === 'boolean')
        return currentRole === 'select' ? 'booleanSelect' : 'checkbox'
    if (schema.type === 'string') {
        if (currentRole === 'textarea')
            return 'textarea'
        if (currentRole === 'color')
            return 'color'
        return 'text'
    }
    if (schema.type === 'number')
        return currentRole === 'slider' ? 'slider' : 'number'
    if (schema.type === 'union') {
        if (currentRole === 'numericText')
            return 'numericText'
        if (isConstUnion(schema))
            return 'select'
    }
    return 'unsupported'
})

function emitPayload(event: 'change' | 'commit', value: any) {
    const payload = { path: props.path, key: fieldKey.value, value, schema: props.schema }
    if (event === 'change')
        emit('change', payload)
    else
        emit('commit', payload)
}

function setValue(value: any, commit = false) {
    setAt(props.root, props.path, value)
    emitPayload('change', value)
    if (commit)
        emitPayload('commit', value)
}

function commitCurrent() {
    emitPayload('commit', currentValue.value)
}

const validationError = computed(() => {
    if (controlKind.value === 'unsupported')
        return undefined
    let candidate = currentValue.value
    if (controlKind.value === 'slider' || controlKind.value === 'number') {
        if (typeof candidate === 'string')
            candidate = toNumber(candidate)
    }
    const error = validateSchemaValue(props.schema, candidate)
    if (!error)
        return undefined
    const custom = getSchemaExtra(props.schema, 'invalidMessage')
    return typeof custom === 'string' ? custom : error
})

// ---------- boolean / select ----------

const trueLabel = computed(() => extras.value.trueLabel ?? '开启')
const falseLabel = computed(() => extras.value.falseLabel ?? '关闭')
const booleanOptions = computed(() => [
    { value: true, label: trueLabel.value },
    { value: false, label: falseLabel.value },
])
const booleanSelectedIndex = computed(() =>
    effectiveValue.value === true ? 0 : effectiveValue.value === false ? 1 : -1)

function onCheckboxChange(evt: Event) {
    setValue((evt.target as HTMLInputElement).checked, true)
}

function onBooleanSelectChange(evt: Event) {
    const index = Number((evt.target as HTMLSelectElement).value)
    const option = booleanOptions.value[index]
    if (option)
        setValue(option.value, true)
}

const unionChoices = computed(() => getUnionChoices(props.schema))
const selectOptions = computed(() => unionChoices.value.map(item => ({
    value: (item as any).value,
    label: getSchemaLabel(item, String((item as any).value)),
})))
const selectedIndex = computed(() =>
    selectOptions.value.findIndex(option => Object.is(option.value, effectiveValue.value)))

function onSelectChange(evt: Event) {
    const index = Number((evt.target as HTMLSelectElement).value)
    const option = selectOptions.value[index]
    if (option)
        setValue(option.value, true)
}

// ---------- text ----------

const textDisplay = computed(() => {
    const value = effectiveValue.value
    return value == null ? '' : String(value)
})
const inputType = computed(() => extras.value.inputType as string | undefined ?? 'text')
const textareaRows = computed(() => extras.value.rows as number | undefined)

function writeText(raw: string, commit: boolean) {
    const value = extras.value.trim ? raw.trim() : raw
    setValue(value, commit)
}

function onTextInput(evt: Event) {
    if (extras.value.lazy)
        return
    writeText((evt.target as HTMLInputElement | HTMLTextAreaElement).value, false)
}

function onTextChange(evt: Event) {
    const target = evt.target as HTMLInputElement | HTMLTextAreaElement
    const raw = target.value
    if (!extras.value.lazy && !extras.value.trim) {
        commitCurrent()
        return
    }
    writeText(raw, true)
    const next = extras.value.trim ? raw.trim() : raw
    if (target.value !== next)
        target.value = next
}

function onNumericTextInput(evt: Event) {
    setValue((evt.target as HTMLInputElement).value, false)
}

function onNumericTextChange(evt: Event) {
    setValue((evt.target as HTMLInputElement).value, true)
}

// ---------- color ----------

const formContext = inject(schemaFormContextKey, undefined)
const pickerRef = ref<any>(null)
let registeredPicker: ColorPickerHandle | undefined

function syncPickerRegistration(handle: ColorPickerHandle | null | undefined) {
    if (!formContext)
        return
    if (registeredPicker && registeredPicker !== handle) {
        formContext.unregisterColorPicker(registeredPicker)
        registeredPicker = undefined
    }
    if (handle) {
        formContext.registerColorPicker(handle)
        registeredPicker = handle
    }
}

watch(pickerRef, handle => syncPickerRegistration(handle), { flush: 'post' })
onBeforeUnmount(() => {
    if (registeredPicker)
        formContext?.unregisterColorPicker(registeredPicker)
    registeredPicker = undefined
})

const colorValue = computed(() => {
    const value = effectiveValue.value
    if (typeof value === 'string')
        return value
    return value == null ? '#000000' : String(value)
})
const colorNullable = computed(() => extras.value.nullable === true)
const colorIsUnset = computed(() => currentValue.value === undefined || currentValue.value === null)
const unsetLabel = computed(() => extras.value.unsetLabel as string | undefined ?? '自定义')
const clearLabel = computed(() => extras.value.clearLabel as string | undefined ?? '清除')
const unsetValue = computed(() => extras.value.unsetValue as string | undefined ?? '#ffffff')

function onColorInput(value: any) {
    setValue(value, false)
}

function onColorDone() {
    commitCurrent()
}

function onColorUnset() {
    setValue(unsetValue.value, true)
}

function onColorClear() {
    setValue(undefined, true)
}

// ---------- number / slider ----------

function toNumber(raw: any): number | undefined {
    if (typeof raw === 'number')
        return Number.isFinite(raw) ? raw : undefined
    if (typeof raw === 'string' && raw.trim() !== '') {
        const parsed = Number(raw)
        return Number.isFinite(parsed) ? parsed : undefined
    }
    return undefined
}

function clampNumber(value: number, min?: number, max?: number): number {
    let result = value
    if (min !== undefined && result < min)
        result = min
    if (max !== undefined && result > max)
        result = max
    return result
}

const writeAsString = computed(() => extras.value.writeAs === 'string')

function writeNumberValue(value: number | undefined, commit = false) {
    let output: any = value
    if (value === undefined)
        output = extras.value.nullable ? undefined : (extras.value.fallback ?? props.schema.meta.default)
    if (typeof output === 'number' && writeAsString.value)
        output = String(output)
    setValue(output, commit)
}

const sliderMin = computed(() => extras.value.sliderMin ?? props.schema.meta.min ?? 0)
const sliderMax = computed(() => extras.value.sliderMax ?? props.schema.meta.max ?? 100)
const sliderStepValue = computed(() =>
    extras.value.sliderStep ?? extras.value.step ?? props.schema.meta.step ?? 1)
const sliderDisplay = computed(() => {
    const current = toNumber(currentValue.value)
    if (current !== undefined)
        return clampNumber(current, sliderMin.value, sliderMax.value)
    const fallback = toNumber(extras.value.sliderFallback ?? props.schema.meta.default)
    return fallback !== undefined
        ? clampNumber(fallback, sliderMin.value, sliderMax.value)
        : sliderMin.value
})

function onSliderInput(evt: Event) {
    const value = toNumber((evt.target as HTMLInputElement).value)
    if (value !== undefined)
        writeNumberValue(value, false)
}

const displayMeta = computed<RangeDisplayOptions>(() => {
    const display = extras.value.display
    return display && typeof display === 'object' ? display : {}
})
const showDisplay = computed(() => !!extras.value.display)
const displayText = computed(() => {
    const value = toNumber(currentValue.value)
        ?? toNumber(extras.value.sliderFallback ?? props.schema.meta.default)
        ?? toNumber(sliderMin.value)
    if (value === undefined)
        return ''
    const fixed = displayMeta.value.fixed
    const numberText = fixed !== undefined ? value.toFixed(fixed) : String(value)
    return `${displayMeta.value.prefix ?? ''}${numberText}${displayMeta.value.suffix ?? ''}`
})

const numberInputMeta = computed<NumberInputOptions>(() => {
    const raw = extras.value.numberInput
    return raw && typeof raw === 'object' ? raw : {}
})
const showNumberInput = computed(() =>
    controlKind.value === 'number' || !!extras.value.numberInput)
const numberMin = computed(() => numberInputMeta.value.min ?? props.schema.meta.min)
const numberMax = computed(() => numberInputMeta.value.max ?? props.schema.meta.max)
const numberStep = computed(() => numberInputMeta.value.step ?? extras.value.step)
const numberPlaceholder = computed(() => numberInputMeta.value.placeholder ?? placeholder.value)

const numberDraft = ref('')
const editingNumber = ref(false)

function formatNumberInput(value: any): string {
    if (value === undefined || value === null)
        return ''
    return typeof value === 'string' ? value : String(value)
}

function syncNumberDraft() {
    if (!editingNumber.value)
        numberDraft.value = formatNumberInput(effectiveValue.value)
}

watch(effectiveValue, syncNumberDraft, { immediate: true })

function onNumberFocus() {
    editingNumber.value = true
}

function onNumberInput(evt: Event) {
    const raw = (evt.target as HTMLInputElement).value
    numberDraft.value = raw
    if (raw.trim() === '')
        return
    const parsed = toNumber(raw)
    if (parsed !== undefined)
        writeNumberValue(parsed, false)
}

function onNumberChange(evt: Event) {
    const target = evt.target as HTMLInputElement
    const raw = target.value
    let parsed = toNumber(raw)
    const nullable = numberInputMeta.value.nullable ?? extras.value.nullable === true
    if (parsed === undefined) {
        if (nullable) {
            writeNumberValue(undefined, true)
            numberDraft.value = ''
            target.value = ''
            return
        }
        parsed = toNumber(numberInputMeta.value.fallback ?? extras.value.fallback ?? props.schema.meta.default)
        if (parsed === undefined) {
            writeNumberValue(undefined, true)
            numberDraft.value = ''
            target.value = ''
            return
        }
    }
    const shouldClamp = extras.value.clamp !== false
    const result = shouldClamp ? clampNumber(parsed, numberMin.value, numberMax.value) : parsed
    writeNumberValue(result, true)
    const display = String(result)
    numberDraft.value = display
    target.value = display
}

function onNumberBlur(evt: Event) {
    editingNumber.value = false
    const target = evt.target as HTMLInputElement
    const formatted = formatNumberInput(currentValue.value)
    numberDraft.value = formatted
    if (target.value !== formatted)
        target.value = formatted
}

// ---------- presets / actions ----------

function applyPreset(preset: FieldPreset) {
    setValue(preset.value, true)
}

function triggerAction(action: FieldAction) {
    emit('action', { ...action, path: props.path, key: fieldKey.value })
}
</script>

<template>
<template v-if="isObjectSchema">
    <template v-if="rootMode || visible">
        <template v-if="!rootMode">
            <tr v-if="objectLabel" class="schemaGroupRow">
                <th colspan="2">{{ objectLabel }}</th>
            </tr>
            <tr v-if="objectHelp.length" class="schemaGroupHelpRow">
                <td colspan="2" class="explain">
                    <p v-for="(item, idx) in objectHelp" :key="idx"
                        :class="item.class" :style="item.color ? { color: item.color } : undefined">
                        {{ item.text }}
                    </p>
                </td>
            </tr>
        </template>
        <template v-for="(segment, segIdx) in segments" :key="segIdx">
            <tr v-if="segment.group?.title" class="schemaGroupRow">
                <th colspan="2">{{ segment.group.title }}</th>
            </tr>
            <tr v-if="segment.groupHelp.length" class="schemaGroupHelpRow">
                <td colspan="2" class="explain">
                    <p v-for="(item, idx) in segment.groupHelp" :key="idx"
                        :class="item.class" :style="item.color ? { color: item.color } : undefined">
                        {{ item.text }}
                    </p>
                </td>
            </tr>
            <SchemaConfigNode
                v-for="entry in segment.entries"
                :key="entry.key"
                :schema="entry.schema"
                :root="root"
                :path="[...path, entry.key]"
                @change="emit('change', $event)"
                @commit="emit('commit', $event)"
                @action="emit('action', $event)"
            />
        </template>
    </template>
</template>
<tr v-else-if="visible" class="schemaFieldRow">
    <td v-if="!fullWidth" class="schemaFieldLabel">{{ label }}</td>
    <td :colspan="fullWidth ? 2 : undefined" class="schemaFieldControl">
        <!-- boolean checkbox -->
        <template v-if="controlKind === 'checkbox'">
            <input type="checkbox" :checked="effectiveValue === true"
                :disabled="schema.meta.disabled || extras.disabled"
                @change="onCheckboxChange" />
        </template>

        <!-- boolean select -->
        <template v-else-if="controlKind === 'booleanSelect'">
            <select :value="booleanSelectedIndex"
                :disabled="schema.meta.disabled || extras.disabled"
                @change="onBooleanSelectChange">
                <option v-if="booleanSelectedIndex < 0" :value="-1" disabled></option>
                <option v-for="(option, idx) in booleanOptions" :key="idx" :value="idx">
                    {{ option.label }}
                </option>
            </select>
        </template>

        <!-- enum select -->
        <template v-else-if="controlKind === 'select'">
            <select :value="selectedIndex"
                :disabled="schema.meta.disabled || extras.disabled"
                @change="onSelectChange">
                <option v-if="selectedIndex < 0" :value="-1" disabled></option>
                <option v-for="(option, idx) in selectOptions" :key="idx" :value="idx">
                    {{ option.label }}
                </option>
            </select>
        </template>

        <!-- plain string input -->
        <template v-else-if="controlKind === 'text'">
            <input :type="inputType" :value="textDisplay"
                :placeholder="placeholder" :class="inputClass" :style="inputStyle"
                :spellcheck="extras.spellcheck"
                :disabled="schema.meta.disabled || extras.disabled"
                @input="onTextInput" @change="onTextChange" />
        </template>

        <!-- numeric-looking free text -->
        <template v-else-if="controlKind === 'numericText'">
            <input :type="inputType" :value="textDisplay"
                :placeholder="placeholder" :class="inputClass" :style="inputStyle"
                :inputmode="inputType === 'number' ? 'decimal' : undefined"
                :disabled="schema.meta.disabled || extras.disabled"
                @input="onNumericTextInput" @change="onNumericTextChange" />
        </template>

        <!-- textarea -->
        <template v-else-if="controlKind === 'textarea'">
            <textarea :value="textDisplay" :rows="textareaRows"
                :placeholder="placeholder" :class="inputClass" :style="inputStyle"
                :spellcheck="extras.spellcheck"
                :disabled="schema.meta.disabled || extras.disabled"
                @input="onTextInput" @change="onTextChange"></textarea>
        </template>

        <!-- color -->
        <template v-else-if="controlKind === 'color'">
            <template v-if="colorNullable && colorIsUnset">
                <button type="button" class="lite" @click="onColorUnset">{{ unsetLabel }}</button>
            </template>
            <template v-else>
                <AuColorPicker ref="pickerRef"
                    :model-value="colorValue"
                    :pos="-120"
                    :panel-click-stop-propagation="true"
                    :entry-respond-delay="1"
                    @update:model-value="onColorInput"
                    @done="onColorDone">
                </AuColorPicker>
                <button v-if="colorNullable" type="button" class="lite" @click="onColorClear">
                    {{ clearLabel }}
                </button>
            </template>
        </template>

        <!-- slider -->
        <template v-else-if="controlKind === 'slider'">
            <div class="schemaSlider">
                <input type="range" :min="sliderMin" :max="sliderMax" :step="sliderStepValue"
                    :value="sliderDisplay"
                    :disabled="schema.meta.disabled || extras.disabled"
                    @input="onSliderInput" @change="commitCurrent" />
                <div v-if="showDisplay" class="rangeValue">{{ displayText }}</div>
                <input v-if="showNumberInput" type="number"
                    :value="numberDraft"
                    :min="numberMin" :max="numberMax" :step="numberStep"
                    :placeholder="numberPlaceholder"
                    :class="inputClass" :style="inputStyle"
                    :disabled="schema.meta.disabled || extras.disabled"
                    @focus="onNumberFocus" @blur="onNumberBlur"
                    @input="onNumberInput" @change="onNumberChange" />
            </div>
        </template>

        <!-- number input -->
        <template v-else-if="controlKind === 'number'">
            <input type="number"
                :value="numberDraft"
                :min="numberMin" :max="numberMax" :step="numberStep"
                :placeholder="numberPlaceholder"
                :class="inputClass" :style="inputStyle"
                :disabled="schema.meta.disabled || extras.disabled"
                @focus="onNumberFocus" @blur="onNumberBlur"
                @input="onNumberInput" @change="onNumberChange" />
        </template>

        <template v-else>
            <span class="smallNote">{{ String(currentValue ?? '') }}</span>
        </template>

        <div v-if="validationError" class="smallNoteVital schemaFieldError">{{ validationError }}</div>

        <div v-if="helpItems.length" class="explain schemaFieldHelp">
            <p v-for="(item, idx) in helpItems" :key="idx"
                :class="item.class" :style="item.color ? { color: item.color } : undefined">
                {{ item.text }}
            </p>
        </div>

        <div v-if="presets.length" class="schemaPresets">
            <button v-for="(preset, idx) in presets" :key="idx" type="button"
                :class="preset.class ?? 'minor'" @click="applyPreset(preset)">
                {{ preset.label }}
            </button>
        </div>

        <div v-if="actions.length" class="schemaActions">
            <button v-for="(action, idx) in actions" :key="idx" type="button"
                :class="action.class ?? 'lite'" @click="triggerAction(action)">
                {{ action.label }}
            </button>
        </div>
    </td>
</tr>
</template>

<style scoped lang="scss">
.schemaGroupRow th {
    text-align: center;
}
.schemaGroupHelpRow td,
.schemaFieldHelp {
    text-align: left;
}
.schemaFieldControl {
    text-align: center;
}
.schemaFieldLabel {
    white-space: pre-line;
}
.schemaFieldError {
    text-align: left;
    margin-top: 2px;
}
.schemaFieldHelp {
    margin-top: 4px;
}
.schemaSlider {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
}
.schemaPresets,
.schemaActions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px;
    margin-top: 4px;
}
.schemaPresets button,
.schemaActions button {
    font-size: 13px;
}
.schemaFieldControl :deep(.acp) {
    margin: auto;
}
</style>
