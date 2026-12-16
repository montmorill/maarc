<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import M3Button from '../ui/M3Button.vue';

const props = withDefaults(defineProps<{
    bgClickClose?: boolean,
    closeBtn?: string|true,
    closeBtnDelay?: number
}>(), {
    bgClick: false,
    closeBtn: undefined,
    closeBtnDelay: 0
})
const emit = defineEmits<{
    (e:'close'): void
}>()

const closeBtnText = computed(()=>{
    if(typeof props.closeBtn == 'string')
        return props.closeBtn
    return '我知道了'
})
const closeBtnActive = ref(false)
const closeBtnCountDown = ref<number>(100)
function handleCloseBtnClick(){
    if(!closeBtnActive.value)
        return
    emit('close')
}
function initCloseBtn(){
    if(!props.closeBtn)
        return
    if(props.closeBtnDelay){
        closeBtnActive.value = false
        closeBtnCountDown.value = Math.round(props.closeBtnDelay)
        let timer = window.setInterval(()=>{
            closeBtnCountDown.value--
            if(closeBtnCountDown.value < 0){
                closeBtnActive.value = true
                window.clearInterval(timer)
            }
        }, 1000)
    }else{
        closeBtnActive.value = true
        closeBtnCountDown.value = -1
    }
}

onMounted(()=>{
    initCloseBtn()
})
</script>

<template>
    <Teleport to="body">
        <div class="md-dialog-layer">
            <div class="md-scrim" @click="()=>{bgClickClose && emit('close')}"></div>
            <div class="md-dialog">
                <slot></slot>
                <div v-if="closeBtn" class="md-dialog__actions">
                    <M3Button
                        :variant="closeBtnActive ? 'filled' : 'tonal'"
                        :disabled="!closeBtnActive"
                        @click="handleCloseBtnClick"
                    >
                        {{ closeBtnText }}
                        <template v-if="closeBtnCountDown >= 0">
                            ({{ closeBtnCountDown }})
                        </template>
                    </M3Button>
                </div>
            </div>
        </div>
    </Teleport>
</template>
