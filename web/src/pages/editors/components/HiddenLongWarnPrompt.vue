<script setup lang="ts">
import Prompt from '@maarc/core/components/common/Prompt.vue';

const emit = defineEmits<{
    (e:'ok'):void
}>()
</script>

<template>
<Prompt>
    <div class="hiddenLong">
        <div class="hiddenLongTitle">警告</div>
        <div>
            长时间离开前，应<b>保存</b>并<b>离开编辑器页面</b><br/>
            否则可能造成进度丢失（被浏览器清理）
        </div>
        <button @click="emit('ok')">我知道了</button>
    </div>
</Prompt>
</template>

<style scoped lang="scss">
.hiddenLong{
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 10px;
    color:var(--md-sys-color-on-surface-variant);
    .hiddenLongTitle{
        color:var(--md-sys-color-on-surface);
        font-size: 22px;
    }
    b{
        color:var(--md-sys-color-secondary)
    }
}
</style>