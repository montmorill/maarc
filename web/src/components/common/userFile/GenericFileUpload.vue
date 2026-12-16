<script setup lang="ts">
import { ref, computed } from 'vue';
import { UserFileType } from '@/app/com/apiTypes';
import { uploadUserFileGuarded } from '@/app/com/userFileUploadGuard';
import { useUniqueComponentsStore } from '@maarc/core/app/globalStores/uniqueComponents';
import { dataSizeStr } from '@/utils/fileUtils/dataSizeStr';
import SideBar from '@maarc/core/components/common/SideBar.vue';

const props = defineProps<{
    type: UserFileType;
    onSuccess?: () => void;
}>();

const { showPop } = useUniqueComponentsStore();

const sidebarRef = ref<InstanceType<typeof SideBar>>();

const file = ref<File>();
const displayName = ref('');
const uploading = ref(false);
const isDragging = ref(false);

const fileSizeStr = computed(() =>
    file.value ? dataSizeStr(file.value.size) : '-'
);

function open() {
    reset();
    sidebarRef.value?.extend();
}

function close() {
    sidebarRef.value?.fold();
}

function reset() {
    file.value = undefined;
    displayName.value = '';
}

function handleFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
        onFileSelected(input.files[0]);
    }
}

function onFileSelected(selected: File) {
    file.value = selected;
    displayName.value = selected.name;
}

function handleDrop(e: DragEvent) {
    isDragging.value = false;
    e.preventDefault();
    if (e.dataTransfer?.files.length) {
        onFileSelected(e.dataTransfer.files[0]);
    }
}

function handleDragOver(e: DragEvent) {
    e.preventDefault();
    isDragging.value = true;
}

function handleDragLeave(e: DragEvent) {
    e.preventDefault();
    isDragging.value = false;
}

function openFileInput() {
    document.getElementById('genericFileUploadInput')?.click();
}

async function upload() {
    if (!file.value) {
        showPop('请先选择文件', 'failed');
        return;
    }
    if (!displayName.value.trim()) {
        showPop('请输入显示名称', 'failed');
        return;
    }
    uploading.value = true;
    try {
        const res = await uploadUserFileGuarded({
            file: file.value,
            fileName: file.value.name,
            displayName: displayName.value.trim(),
            type: props.type
        });
        if (res === 'ok') {
            showPop('上传成功', 'success');
            close();
            reset();
            props.onSuccess?.();
        } else if (res === 'canceled') {
            showPop('已取消上传', 'info');
        } else {
            showPop('上传失败', 'failed');
        }
    } finally {
        uploading.value = false;
    }
}

defineExpose({ open, close });
</script>

<template>
    <SideBar ref="sidebarRef">
        <div class="genericFileUpload">
            <h1>上传文件</h1>
            <div
                class="dropZone"
                :class="{ dragging: isDragging }"
                @click="openFileInput"
                @drop="handleDrop"
                @dragover="handleDragOver"
                @dragleave="handleDragLeave"
            >
                <input
                    id="genericFileUploadInput"
                    type="file"
                    accept="application/json"
                    @change="handleFileChange"
                />
                <div class="dropZoneText">
                    <span>点击或拖动 JSON 文件到此处</span>
                </div>
            </div>

            <div v-if="file" class="fileInfo">
                <div class="infoRow">
                    <span class="label">文件：</span>
                    <span class="value fileName" :title="file.name">{{ file.name }}</span>
                </div>
                <div class="infoRow">
                    <span class="label">大小：</span>
                    <span class="value">{{ fileSizeStr }}</span>
                </div>
            </div>

            <div class="inputRow">
                <label>显示名称</label>
                <input v-model="displayName" placeholder="输入显示名称" />
            </div>

            <button
                class="uploadBtn"
                :disabled="uploading || !file"
                @click="upload"
            >
                {{ uploading ? '上传中…' : '上传' }}
            </button>
        </div>
    </SideBar>
</template>

<style scoped lang="scss">
.genericFileUpload {
    display: flex;
    flex-direction: column;
    gap: var(--md-sys-spacing-3);
    min-width: 0;
}

.dropZone {
    border: 2px dashed var(--md-sys-color-outline);
    border-radius: 8px;
    padding: 30px 10px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.2s, background-color 0.2s;
    color: var(--md-sys-color-on-surface-variant);
    input[type='file'] {
        display: none;
    }
    &.dragging {
        border-color: var(--md-sys-color-primary);
        background-color: var(--md-sys-color-info-container);
        color: var(--md-sys-color-primary);
    }
    &:hover {
        border-color: var(--md-sys-color-primary);
        color: var(--md-sys-color-primary);
    }
}

.dropZoneText {
    font-size: 14px;
    pointer-events: none;
}

.fileInfo {
    font-size: 13px;
    color: var(--md-sys-color-on-surface);
    min-width: 0;
    .infoRow {
        display: flex;
        flex-wrap: wrap;
        gap: var(--md-sys-spacing-1);
        margin-bottom: 4px;
    }
    .label {
        color: var(--md-sys-color-on-surface-variant);
        white-space: nowrap;
    }
    .fileName {
        min-width: 0;
        word-break: break-all;
        overflow-wrap: anywhere;
    }
}

.inputRow {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    label {
        font-size: 13px;
        color: var(--md-sys-color-on-surface-variant);
    }
    input {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        margin: 0;
        box-sizing: border-box;
    }
}

.uploadBtn {
    width: 100%;
    margin: 0;
}

h1 {
    text-align: center;
    padding: 0px 0px 4px;
    margin: 6px 0px 4px;
    font-size: 20px;
    font-weight: bold;
    border-bottom: none;
}
</style>
