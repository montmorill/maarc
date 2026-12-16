<script setup lang="ts">
withDefaults(defineProps<{
    variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated' | 'danger' | 'success',
    size?: 'sm' | 'md' | 'lg',
    block?: boolean,
    type?: 'button' | 'submit' | 'reset',
    disabled?: boolean,
}>(), {
    variant: 'filled',
    size: 'md',
    block: false,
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
        class="md-btn"
        :class="[
            `md-btn--${variant}`,
            size !== 'md' ? `md-btn--${size}` : '',
            { 'md-btn--block': block },
        ]"
        @click="onClick"
    >
        <slot name="icon"></slot>
        <span v-if="$slots.default"><slot></slot></span>
    </button>
</template>
