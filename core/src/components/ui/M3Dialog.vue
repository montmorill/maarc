<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'

const props = withDefaults(defineProps<{
    modelValue: boolean,
    title?: string,
    persistent?: boolean,
}>(), {
    persistent: false,
})

const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void
}>()

function close() {
    if (props.persistent) return
    emit('update:modelValue', false)
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && props.modelValue) close()
}

watch(() => props.modelValue, (open) => {
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
}, { immediate: true })

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
    <Teleport to="body">
        <div v-if="modelValue" class="md-dialog-layer" role="presentation">
            <div class="md-scrim" @click="close"></div>
            <div class="md-dialog" role="dialog" aria-modal="true" :aria-label="title">
                <div v-if="title || $slots.header" class="md-dialog__title">
                    <slot name="header">{{ title }}</slot>
                </div>
                <div class="md-dialog__content">
                    <slot></slot>
                </div>
                <div v-if="$slots.actions" class="md-dialog__actions">
                    <slot name="actions"></slot>
                </div>
            </div>
        </div>
    </Teleport>
</template>
