<script lang="ts" setup>
import { useEditorLocalConfigStore } from '@maarc/core/app/localConfig/editorLocalConfig';
import { editorConfigSchema } from '@maarc/core/models/schemas';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigForm from './shared/SchemaConfigForm.vue';
import PerformanceConfig from './PerformanceConfig.vue';
import { onMounted } from 'vue';

const configStore = useEditorLocalConfigStore()

onMounted(()=>{
    configStore.backCompat()
})
</script>

<template>
<ConfigSection :title="'编辑器'">
    <SchemaConfigForm :schema="editorConfigSchema" :model="configStore" />
    <div class="explain schemaSectionNote">
        <p>此处所有设置都存储在浏览器内（不随存档存储）</p>
    </div>
</ConfigSection>
<PerformanceConfig />
</template>

<style lang="scss" scoped>
.schemaSectionNote{
    text-align: left;
    margin-top: 4px;
}
</style>
