<script setup lang="ts">
import { computed } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
    modelValue?: string | number | null,
    label?: string,
    placeholder?: string,
    hint?: string,
    error?: string | boolean,
    variant?: 'filled' | 'outlined',
    type?: string,
    multiline?: boolean,
    rows?: number,
    disabled?: boolean,
    readonly?: boolean,
    id?: string,
}>(), {
    modelValue: '',
    variant: 'filled',
    type: 'text',
    multiline: false,
    rows: 3,
    disabled: false,
    readonly: false,
})

const emit = defineEmits<{
    (e: 'update:modelValue', value: string): void
    (e: 'focus', event: FocusEvent): void
    (e: 'blur', event: FocusEvent): void
}>()

const value = computed(() => props.modelValue ?? '')
const isError = computed(() => !!props.error)
const supportText = computed(() => {
    if (typeof props.error === 'string' && props.error) return props.error
    return props.hint
})

function onInput(event: Event) {
    emit('update:modelValue', (event.target as HTMLInputElement | HTMLTextAreaElement).value)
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
            <textarea
                v-if="multiline"
                :id="id"
                :value="value"
                :placeholder="placeholder"
                :rows="rows"
                :disabled="disabled"
                :readonly="readonly"
                class="md-field__input"
                v-bind="$attrs"
                @input="onInput"
                @focus="emit('focus', $event)"
                @blur="emit('blur', $event)"
            ></textarea>
            <input
                v-else
                :id="id"
                :type="type"
                :value="value"
                :placeholder="placeholder"
                :disabled="disabled"
                :readonly="readonly"
                class="md-field__input"
                v-bind="$attrs"
                @input="onInput"
                @focus="emit('focus', $event)"
                @blur="emit('blur', $event)"
            />
        </span>
        <span v-if="supportText" class="md-field__support">{{ supportText }}</span>
    </label>
</template>
