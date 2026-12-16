<script setup lang="ts">
withDefaults(defineProps<{
    label?: string,
    selected?: boolean,
    tonal?: boolean,
    clickable?: boolean,
}>(), {
    selected: false,
    tonal: false,
    clickable: false,
})

const emit = defineEmits<{
    (e: 'click', event: MouseEvent): void
}>()
</script>

<template>
    <button
        v-if="clickable"
        type="button"
        class="md-chip"
        :class="{ 'md-chip--selected': selected, 'md-chip--tonal': tonal }"
        @click="emit('click', $event)"
    >
        <slot>{{ label }}</slot>
    </button>
    <span
        v-else
        class="md-chip"
        :class="{ 'md-chip--selected': selected, 'md-chip--tonal': tonal }"
    >
        <slot>{{ label }}</slot>
    </span>
</template>
