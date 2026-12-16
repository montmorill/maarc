<script setup lang="ts">
import ConfigSection from '../../configs/shared/ConfigSection.vue';
import SchemaConfigForm from '../../configs/shared/SchemaConfigForm.vue';
import { storeToRefs } from 'pinia';
import { useExportLocalConfigStore } from '@maarc/core/app/localConfig/exportLocalConfig';
import { exportMiniImageSchema } from '@maarc/core/models/schemas';

const { miniImage } = storeToRefs(useExportLocalConfigStore())
</script>

<template>
<ConfigSection :title="'略缩图'">
    <SchemaConfigForm :schema="exportMiniImageSchema" :model="miniImage" />
</ConfigSection>
</template>
