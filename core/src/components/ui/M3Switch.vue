<script setup lang="ts">
withDefaults(defineProps<{
    modelValue?: boolean,
    label?: string,
    disabled?: boolean,
}>(), {
    modelValue: false,
    disabled: false,
})

const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void
    (e: 'change', value: boolean): void
}>()

function onChange(event: Event) {
    const checked = (event.target as HTMLInputElement).checked
    emit('update:modelValue', checked)
    emit('change', checked)
}
</script>

<template>
    <label class="md-switch" :class="{ 'md-switch--disabled': disabled }">
        <input
            type="checkbox"
            class="md-switch__input"
            :checked="modelValue"
            :disabled="disabled"
            @change="onChange"
        />
        <span class="md-switch__track">
            <span class="md-switch__thumb"></span>
        </span>
        <span v-if="label" class="md-switch__label">{{ label }}</span>
    </label>
</template>
