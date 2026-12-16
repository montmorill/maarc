<script setup lang="ts">
import { computed } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
    modelValue?: string | number | null,
    options: { label: string, value: string | number }[],
    label?: string,
    hint?: string,
    error?: string | boolean,
    variant?: 'filled' | 'outlined',
    disabled?: boolean,
}>(), {
    modelValue: '',
    variant: 'filled',
    disabled: false,
})

const emit = defineEmits<{
    (e: 'update:modelValue', value: string | number): void
}>()

const isError = computed(() => !!props.error)
const supportText = computed(() => {
    if (typeof props.error === 'string' && props.error) return props.error
    return props.hint
})
const selectedValue = computed(() => {
    const matched = props.options.find(o => String(o.value) === String(props.modelValue ?? ''))
    return matched ? String(matched.value) : String(props.modelValue ?? '')
})

function onChange(event: Event) {
    const raw = (event.target as HTMLSelectElement).value
    const matched = props.options.find(o => String(o.value) === raw)
    emit('update:modelValue', matched ? matched.value : raw)
}
</script>

<template>
    <label
        class="md-field"
        :class="[
            `md-field--${variant}`,
            { 'md-field--disabled': disabled, 'md-field--error': isError, 'md-field--no-label': !label },
        ]"
    >
        <span class="md-field__box">
            <span v-if="label" class="md-field__label">{{ label }}</span>
            <select
                :value="selectedValue"
                :disabled="disabled"
                class="md-field__input md-field__select"
                v-bind="$attrs"
                @change="onChange"
            >
                <option v-for="option in options" :key="String(option.value)" :value="String(option.value)">
                    {{ option.label }}
                </option>
            </select>
            <span class="md-field__arrow" aria-hidden="true"></span>
        </span>
        <span v-if="supportText" class="md-field__support">{{ supportText }}</span>
    </label>
</template>
