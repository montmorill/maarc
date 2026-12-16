<script setup lang="ts">
// 极简全局弹窗：支持多条消息同时弹出（按序堆叠、互不遮挡），到时自动消失，点击可立即关闭。
// 行为约定见 core/README.md「回调注入接口」一节。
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

function show(msg: string, type: BoxType) {
    const newBox: msgBox = {
        right: rightDefault,
        msg: msg,
        created: Number(new Date()),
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

let interval:number;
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

<style scoped lang="scss">
.box {
    position: fixed;
    top: 100px;
    right:-200px;
    min-height: 60px;
    max-width: calc(100vw - 24px);
    box-sizing: border-box;
    padding: var(--md-sys-spacing-3) var(--md-sys-spacing-4);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: 0.5s;
    margin: 0px;
    color:var(--md-sys-color-on-surface);
    border-radius: var(--md-sys-shape-corner-small);
    box-shadow: var(--md-sys-elevation-level2);
    z-index: 1000000;
    div{
        max-width: 100%;
        color: inherit;
        word-break: break-all;
        overflow-wrap: anywhere;
        white-space: pre-wrap;
    }
    &.success{
        background-color: var(--md-sys-color-success);
        color: var(--md-sys-color-on-success);
    }
    &.failed{
        background-color: var(--md-sys-color-error);
        color: var(--md-sys-color-on-error);
    }
    &.info{
        background-color: var(--md-sys-color-inverse-surface);
        color: var(--md-sys-color-inverse-on-surface);
    }
    &.warning{
        background-color: var(--md-sys-color-warning-container);
        color: var(--md-sys-color-on-warning-container);
    }
}
</style>
