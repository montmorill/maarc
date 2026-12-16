<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{
    release: ()=>void,
    save: ()=>Promise<void>
}>();
const noSave = ref<boolean>(false);
function ok(){
    if(noSave.value){
        props.release();
    }
    emits('ok')
}
async function clickSave(){
    await props.save()
    emits('ok')
}
const emits = defineEmits<{
    (e:'ok'):void
}>()
</script>

<template>
    <div class="unsavedWarning fixFill">
        <div class="background fixFill"></div>
        <div class="panel">
            <h2>警告</h2>
            <div>
                有未保存的更改，离开前应先保存
            </div>
            <div>
                <button @click="clickSave">点击保存</button>
            </div>
            <div class="noSave">
                <input v-model="noSave" type="checkbox"> 我要不保存直接离开
            </div>
            <div>
                <button :class="noSave?'danger':'ok'" @click="ok">OK</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.unsavedWarning{
    z-index: 20000;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
}
.background{
    background-color: var(--md-sys-color-on-surface);
    opacity: 0.2;
}
.panel{
    border-radius: var(--md-sys-shape-corner-medium);
    box-shadow: var(--md-sys-elevation-level3);
    min-height: 200px;
    height: auto;
    width: min(300px, calc(100vw - 32px));
    max-width: 100%;
    box-sizing: border-box;
    background-color: var(--md-sys-color-surface);
    z-index: 20001;
    display: flex;
    flex-direction: column;
    justify-content: space-around;
    align-items: center;
    gap: var(--md-sys-spacing-2);
    padding: var(--md-sys-spacing-4);
    text-align: center;
    overflow-wrap: anywhere;
}
.noSave{
    display: flex;
    align-items: center;
    gap: var(--md-sys-spacing-1);
    margin-top: var(--md-sys-spacing-4);
}
.fixFill{
  position: fixed;
  inset: 0px;
}
</style>