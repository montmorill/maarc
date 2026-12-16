<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { apiWaitKeyPrefix, apiCancelableMs, useApiStore } from '@/app/com/apiStore';

const showReasons = ref<Set<string>>(new Set())
const showing =  computed(()=>{
    return showReasons.value.size > 0;
})
function setShowing(reason:string, value: boolean){
    if(value){
        showReasons.value.add(reason); 
    }else{
        showReasons.value.delete(reason);
    }
}

const apiStore = useApiStore()
const showCancelBtn = ref(false)
const anyApiWaiting = computed(()=>{
    return [...showReasons.value].some(x=>x.startsWith(apiWaitKeyPrefix));
})
const waitStartAt = ref(0);
let waitTimeTooLongCheckTimer:number = 0
watch(anyApiWaiting, (newValue)=>{
    window.clearInterval(waitTimeTooLongCheckTimer)
    if(newValue){
        waitStartAt.value = Date.now();
        waitTimeTooLongCheckTimer = window.setInterval(()=>{
            if(Date.now() - waitStartAt.value > apiCancelableMs){
                showCancelBtn.value = true;
                window.clearInterval(waitTimeTooLongCheckTimer)
            } 
        }, 100)
    }
    else{
        showCancelBtn.value = false;
    }
})
defineExpose({
    setShowing
});
</script>

<template>
<div class="wait" :class="{showing}">
    <div class="overlay">
        <div class="spinner" role="progressbar" aria-label="加载中"></div>
        <button v-if="showCancelBtn" class="cancelWaiting md-btn md-btn--tonal md-btn--sm" @click="apiStore.abortAll">
            取消
        </button>
    </div>
</div>
</template>

<style scoped lang="scss">
.wait{
    position: fixed;
    inset: 0;
    z-index: 50000;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(0, 0, 0, 0.32);
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--md-sys-motion-duration-medium1) var(--md-sys-motion-easing-standard),
        visibility 0s linear var(--md-sys-motion-duration-medium1);
}
.wait.showing{
    visibility: visible;
    opacity: 1;
    pointer-events: auto;
    transition: opacity var(--md-sys-motion-duration-medium1) var(--md-sys-motion-easing-standard),
        visibility 0s;
}
.overlay{
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--md-sys-spacing-6);
    opacity: 1;
}
.spinner{
    width: 56px;
    height: 56px;
    box-sizing: border-box;
    border: 4px solid var(--md-sys-color-surface-container-highest);
    border-top-color: var(--md-sys-color-primary);
    border-radius: 50%;
    animation: spin 1s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
@keyframes spin{
    to { transform: rotate(360deg); }
}
.cancelWaiting{
    min-height: 32px;
    height: 32px;
    padding: 0 var(--md-sys-spacing-4);
    box-sizing: border-box;
}
</style>