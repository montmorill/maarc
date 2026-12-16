<script setup lang="ts">
import { onMounted, ref } from 'vue';

const props = defineProps<{
    type:"info"|"warn"|"danger"|"success",
    title?:string,
    maxWidth?:string
}>();
const title = ref<string>();
onMounted(()=>{
    if(!props.title){
        if(props.type=='info'){
            title.value = "⚠ 注意"
        }else if(props.type=='warn'){
            title.value = "⚠ 注意"
        }else if(props.type=='danger'){
            title.value = "⚠ 警告"
        }
    }else{
        title.value = props.title;
    }
})
</script>

<template>
    <div class="md-notice-outer">
        <div class="md-notice" :class="`md-notice--${props.type}`" :style="{maxWidth:maxWidth}">
            <div class="md-notice__title">{{ title }}</div>
            <slot></slot>
        </div>
    </div>
</template>
