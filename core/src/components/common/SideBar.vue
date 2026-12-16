<script setup lang="ts">
import { computed, ref } from 'vue';

const showing = ref<boolean>(false);
const open = ref<boolean>(false);
let movingTimer: number = 0
let folding: boolean = false

const props = defineProps<{
    width?:number,
    shrinkWay?:'v-if'|'v-show',
    enforceYScroll?:boolean,
    bodyNoPosition?:boolean
}>()
const emit = defineEmits<{
    (e:'extend'):void,
    (e:'fold'):void,
}>()

const onlyHideWhenShrink = computed<boolean>(()=>props.shrinkWay=='v-show')

function extend(){
    if(showing.value && !folding)
        return
    folding = false
    window.clearTimeout(movingTimer)
    showing.value = true
    open.value = true
    emit('extend');
}
function fold(){
    if(!showing.value || folding)
        return
    folding = true
    window.clearTimeout(movingTimer)
    open.value = false
    movingTimer = window.setTimeout(()=>{
        showing.value = false
        folding = false
    }, 300)
    emit('fold');
}
defineExpose({extend,fold})
</script>

<template>
<div class="md-drawer-outer">
    <div class="md-drawer-cover" v-show="showing" :class="{ 'md-drawer-cover--open': open }" @click="fold"></div>
    <aside
        class="md-drawer"
        :class="{ 'md-drawer--open': open }"
        :style="{ '--md-drawer-width': (props.width ? props.width + 'px' : '300px') }"
    >
        <div
            class="md-drawer__body"
            v-show="showing"
            :class="{
                'md-drawer__body--scroll': props.enforceYScroll,
                'md-drawer__body--static': props.bodyNoPosition,
            }"
        >
            <slot v-if="showing || onlyHideWhenShrink"></slot>
        </div>
    </aside>
</div>
</template>
