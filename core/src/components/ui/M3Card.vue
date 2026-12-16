<script setup lang="ts">
withDefaults(defineProps<{
    variant?: 'elevated' | 'filled' | 'outlined',
    title?: string,
    subtitle?: string,
    interactive?: boolean,
}>(), {
    variant: 'elevated',
    interactive: false,
})
</script>

<template>
    <div class="md-card" :class="[`md-card--${variant}`, { 'md-card--interactive': interactive }]">
        <div v-if="title || subtitle || $slots.header" class="md-card__header">
            <slot name="header">
                <div v-if="title" class="md-card__title">{{ title }}</div>
                <div v-if="subtitle" class="md-card__subtitle">{{ subtitle }}</div>
            </slot>
        </div>
        <div class="md-card__content">
            <slot></slot>
        </div>
        <div v-if="$slots.actions" class="md-card__actions">
            <slot name="actions"></slot>
        </div>
    </div>
</template>
