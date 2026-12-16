<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue';

const props = defineProps<{texts:string[]}>();
const selectedTab = ref<number>(0);
function switchTo(idx:number){
    selectedTab.value = idx;
    var counter = 0;
    for(var e of tabs){
        if(counter==idx){
            if(e.tagName.toLowerCase()=='table'){
                (e as HTMLElement).style.display='table'
            }else{
                (e as HTMLElement).style.display='block'
            }
        }else{
            (e as HTMLElement).style.display='none'
        }
        counter++;
    }
    emit('switch',idx);
}
const emit = defineEmits<{
    (e:'switch',idx:number):void
}>();
var tabs:HTMLCollection;
const tabsContainer = useTemplateRef("tabsContainer")
onMounted(async ()=>{
    //可能子代组件没挂载好导致获取不到，必须等到下一个tick再执行
    await nextTick();
    if(tabsContainer.value){
        tabs = tabsContainer.value?.children;
    }
    switchTo(0);
})
</script>

<template>
    <div class="md-tabs-layout">
        <div class="md-tabs" role="tablist">
            <button
                v-for="t,idx in props.texts"
                :key="idx"
                type="button"
                role="tab"
                :aria-selected="idx == selectedTab"
                @click="switchTo(idx)"
                class="md-tab"
                :class="{'md-tab--selected': idx == selectedTab}"
            >
                {{ t }}
            </button>
        </div>
        <div class="md-tabs-content" ref="tabsContainer">
            <slot></slot>
        </div>
    </div>
</template>
