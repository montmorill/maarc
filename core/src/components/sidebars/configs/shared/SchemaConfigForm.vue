<script setup lang="ts">
import { provide } from 'vue'
import type Schema from 'schemastery'
import SchemaConfigNode from './SchemaConfigNode.vue'
import {
    schemaFormContextKey,
    type ColorPickerHandle,
    type SchemaActionPayload,
    type SchemaChangePayload,
    type SchemaCommitPayload,
} from './schemaFormContext'

defineOptions({ name: 'SchemaConfigForm' })

defineProps<{
    schema: Schema
    model: any
    tableClass?: string
}>()

const emit = defineEmits<{
    (e: 'change', payload: SchemaChangePayload): void
    (e: 'commit', payload: SchemaCommitPayload): void
    (e: 'action', payload: SchemaActionPayload): void
}>()

const colorPickers = new Set<ColorPickerHandle>()

provide(schemaFormContextKey, {
    registerColorPicker(handle) {
        colorPickers.add(handle)
    },
    unregisterColorPicker(handle) {
        colorPickers.delete(handle)
    },
})

function closeColorPickers() {
    for (const picker of colorPickers)
        picker.closePanel?.()
}
</script>

<template>
<table class="fullWidth schemaConfigForm" :class="tableClass" @click="closeColorPickers">
    <tbody>
        <SchemaConfigNode
            :schema="schema"
            :root="model"
            :path="[]"
            root-mode
            @change="emit('change', $event)"
            @commit="emit('commit', $event)"
            @action="emit('action', $event)"
        />
    </tbody>
</table>
</template>
