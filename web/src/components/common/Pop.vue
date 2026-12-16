<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { BoxType } from '@maarc/core/components/common/types/pop';

const rightDefault = -200;
const height = 70;
const top = 40;

interface msgBox {
    right: number,
    msg: string,
    created: number,
    type: BoxType
}
const boxes = ref<msgBox[]>([])

function show(msg: string,type: BoxType) {
    const newBox:msgBox = {
        right: rightDefault,
        msg: msg,
        created:Number(new Date()),
        type
    };
    boxes.value.push(newBox)
}
function refresh() {
    if(boxes.value.length==0){
        return;
    }
    const now = Number(new Date());
    boxes.value.filter(x=>{
        return now - x.created < 2000 && now-x.created>100
    }).forEach((b)=>{
        b.right = 0
    });
    boxes.value.filter(x=>{
        return now - x.created >= 2000
    }).forEach((b)=>{
        b.right = rightDefault
    });
    boxes.value = boxes.value.filter(x=>{
        return now-x.created <= 2500
    });
}
function remove(idx:number){
    boxes.value.splice(idx, 1);
}

var interval:number; 
onMounted(()=>{
    interval = window.setInterval(refresh,50)
})
onBeforeUnmount(()=>{
    clearInterval(interval);
})

defineExpose({ show }) 

</script>

<template>
    <div v-for="box,index in boxes" :key="box.created" @click="remove(index)" class="box" :style="{ 
        right: `calc(${box.right}px + env(safe-area-inset-right, 0px))`,
        width: (-rightDefault) + 'px',
        top: `calc(${height*index + top}px + env(safe-area-inset-top, 0px))`
         }" :class="box.type">
        <div>
            {{ box.msg }}
        </div>
    </div>
</template>

<style scoped>
.box {
    position: fixed;
    top: 100px;
    right: -200px;
    min-height: 48px;
    max-width: calc(100vw - 24px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--md-sys-spacing-3) var(--md-sys-spacing-4);
    box-sizing: border-box;
    transition: right var(--md-sys-motion-duration-medium2) var(--md-sys-motion-easing-emphasized);
    margin: 0;
    border-radius: var(--md-sys-shape-corner-small);
    background-color: var(--md-sys-color-inverse-surface);
    color: var(--md-sys-color-inverse-on-surface);
    box-shadow: var(--md-sys-elevation-level3);
    font-family: var(--md-sys-typescale-font-family);
    font-size: var(--md-sys-typescale-body-medium-size);
    line-height: var(--md-sys-typescale-body-medium-line-height);
    z-index: 1000000;
}
.box div {
    max-width: 180px;
    word-break: break-word;
    white-space: pre-wrap;
    text-align: center;
}
.success {
    background-color: var(--md-sys-color-success);
    color: var(--md-sys-color-on-success);
}
.failed {
    background-color: var(--md-sys-color-error);
    color: var(--md-sys-color-on-error);
}
.info {
    background-color: var(--md-sys-color-inverse-surface);
    color: var(--md-sys-color-inverse-on-surface);
}
.warning {
    background-color: var(--md-sys-color-warning-container);
    color: var(--md-sys-color-on-warning-container);
}
</style>