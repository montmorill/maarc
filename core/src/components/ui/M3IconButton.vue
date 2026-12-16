<script setup lang="ts">
withDefaults(defineProps<{
    variant?: 'standard' | 'filled' | 'tonal' | 'outlined',
    size?: 'sm' | 'md',
    selected?: boolean,
    label?: string,
    type?: 'button' | 'submit' | 'reset',
    disabled?: boolean,
}>(), {
    variant: 'standard',
    size: 'md',
    selected: false,
    type: 'button',
    disabled: false,
})

const emit = defineEmits<{
    (e: 'click', event: MouseEvent): void
}>()

function onClick(event: MouseEvent) {
    emit('click', event)
}
</script>

<template>
    <button
        :type="type"
        :disabled="disabled"
        :aria-label="label"
        :title="label"
        class="md-icon-btn"
        :class="[
            variant !== 'standard' ? `md-icon-btn--${variant}` : '',
            size === 'sm' ? 'md-icon-btn--sm' : '',
            { 'md-icon-btn--selected': selected },
        ]"
        @click="onClick"
    >
        <slot></slot>
    </button>
</template>
