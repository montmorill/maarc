<script setup lang="ts">
import ConfigSection from '../../configs/shared/ConfigSection.vue';
import SchemaConfigForm from '../../configs/shared/SchemaConfigForm.vue';
import { storeToRefs } from 'pinia';
import { useExportLocalConfigStore } from '@maarc/core/app/localConfig/exportLocalConfig';
import { exportAnimationMiniSchema } from '@maarc/core/models/schemas';
import Notice from '@maarc/core/components/common/Notice.vue';

const { animationMini } = storeToRefs(useExportLocalConfigStore())
</script>

<template>
<ConfigSection :title="'略缩图动画'">
    <SchemaConfigForm :schema="exportAnimationMiniSchema" :model="animationMini" />
    <div v-if="animationMini.mini.sideLength >= 1024" class="animationNotice">
        <Notice :type="'warn'">
            选择 1024 以上时，时间和内存消耗会显著提升，可能用时很久，可能爆内存（尤其是移动端）
        </Notice>
    </div>
</ConfigSection>
</template>

<style scoped lang="scss">
.animationNotice{
    padding: 4px 0;
}
</style>
