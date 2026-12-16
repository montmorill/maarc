<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
    initial?:'left'|'right',
    leftColor?:string,
    rightColor?:string,
    leftText?:string,
    rightText?:string,
    sliderWidthPx?:number,
}>()
const emit = defineEmits<{
    (e:'left'):void,
    (e:'right'):void,
}>()

const status = ref<'left'|'right'>(props.initial ?? 'left')
const color = computed(()=>{
    return status.value==='left'
        ? (props.leftColor ?? 'var(--md-sys-color-primary)')
        : (props.rightColor ?? 'var(--md-sys-color-primary)')
})
const text = computed(()=>{
    return status.value==='left'
       ? (props.leftText?? '左')
        : (props.rightText?? '右')
})
function toggle(){
    status.value = status.value==='left'?'right':'left'
    if(status.value==='left'){
        emit('left')
    }else{
        emit('right')
    }
}
</script>

<template>
<div class="md-toggle" :style="{ '--md-toggle-color': color, '--md-toggle-thumb-width': (props.sliderWidthPx ?? 40) + 'px' }">
    <button
        type="button"
        class="md-toggle__track"
        role="switch"
        :aria-checked="status === 'right'"
        @click="toggle"
    >
        <span class="md-toggle__thumb" :class="{ 'md-toggle__thumb--right': status === 'right' }">{{ text }}</span>
    </button>
</div>
</template>
