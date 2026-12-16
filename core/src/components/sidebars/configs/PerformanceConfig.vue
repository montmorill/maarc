<script lang="ts" setup>
import { useEditorLocalConfigStore } from '@maarc/core/app/localConfig/editorLocalConfig';
import { performanceConfigSchema } from '@maarc/core/models/schemas';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigForm from './shared/SchemaConfigForm.vue';

const configStore = useEditorLocalConfigStore()
</script>

<template>
<ConfigSection :title="'性能优化'">
    <SchemaConfigForm :schema="performanceConfigSchema" :model="configStore" />
</ConfigSection>
</template>
