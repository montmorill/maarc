<script setup lang="ts">
import { useApiStore } from '@/app/com/apiStore';
import { SaveWarnDto } from '@/app/com/apiTypes';
import { useUserInfoStore } from '@/app/globalStores/userInfo';
import { useEditorsRoutesJump } from '@/pages/editors/routes/routesJump';
import { useEnteredCanvasFromStore } from '@/app/globalStores/enteredCanvasFrom';
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

const api = useApiStore()
const router = useRouter()
const { editorRoute } = useEditorsRoutesJump()
const userInfoStore = useUserInfoStore()
const { setEnteredFrom } = useEnteredCanvasFromStore()

const warns = ref<SaveWarnDto[]>([])
const loading = ref(false)
const error = ref('')
const mineOnly = ref(true)

const isAdmin = computed(() => userInfoStore.isAdmin)

async function loadWarns() {
    loading.value = true
    error.value = ''
    try {
        const res = await api.saveComment.getAllWarns(mineOnly.value)
        if (res) {
            warns.value = res
        }
    } catch (e) {
        error.value = '加载失败'
    } finally {
        loading.value = false
    }
}

function openEditor(saveId: number | undefined) {
    if (!saveId) return
    setEnteredFrom()
    router.push(editorRoute(saveId))
}

function openUserSaves() {
    router.push({ name: 'mySaves' })
}

function formatTimeDiff(created: string | undefined, saveLastActive: string | undefined): string | null {
    if (!created || !saveLastActive) return null
    const createdDate = new Date(created.replace(' ', 'T'))
    const activeDate = new Date(saveLastActive.replace(' ', 'T'))
    const diffMs = activeDate.getTime() - createdDate.getTime()
    if (diffMs <= 0) return null
    const diffMinutes = Math.floor(diffMs / 60000)
    if (diffMinutes < 60) {
        return `${diffMinutes}分钟`
    }
    const diffHours = Math.floor(diffMinutes / 60)
    return `${diffHours}小时`
}

async function deprecateWarn(id: number | undefined) {
    if (!id) return
    if (!window.confirm('确定要消除此提醒吗？')) return
    try {
        const res = await api.saveComment.setDeprecated(id)
        if (res) {
            await loadWarns()
        }
    } catch (e) {
        error.value = '操作失败'
    }
}

watch(mineOnly, () => {
    loadWarns()
})

onMounted(() => {
    loadWarns()
})
</script>

<template>
    <div class="save-warns-page">
        <h1 class="h1WithBtns">
            <span>存档问题提醒</span>
            <div>
                <label class="mine-only-check">
                    <input v-model="mineOnly" type="checkbox" /> 只看我的
                </label>
            </div>
        </h1>
        <div v-if="loading" class="loading">
            加载中...
        </div>
        <div v-else-if="error" class="error">
            {{ error }}
        </div>
        <div v-else-if="warns.length === 0" class="empty">
            暂无有效提醒
        </div>
        <div v-else class="warn-list">
            <div v-for="w in warns" :key="w.id" class="warn-item">
                <div class="warn-header">
                    <span class="save-name" @click="openEditor(w.saveId)">{{ w.saveName }}</span>
                    <div class="header-right">
                        <span class="save-owner" @click="openUserSaves">所有者: {{ w.saveOwnerName }}</span>
                    </div>
                </div>
                <div class="warn-body">
                    <div class="warn-content">{{ w.content }}</div>
                    <div class="warn-meta">
                        <span>提醒者: {{ w.commentAuthorName }}</span>
                        <span>提醒时间: {{ w.created }}</span>
                    </div>
                </div>
                <div class="warn-footer">
                    <div class="footer-left">
                        <span>存档上次更新: {{ w.saveLastActive }}</span>
                        <span v-if="formatTimeDiff(w.created, w.saveLastActive)" class="time-diff">
                            更新滞后: {{ formatTimeDiff(w.created, w.saveLastActive) }}
                        </span>
                    </div>
                    <div class="footer-right">
                        <button v-if="isAdmin" class="cancel" @click="deprecateWarn(w.id)">消除</button>
                        <button @click="openEditor(w.saveId)">进入查看</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style lang="scss" scoped>
.save-warns-page {
    max-width: 900px;
    margin: 0 auto;
    padding: 0 var(--md-sys-spacing-2);
    box-sizing: border-box;
    overflow-wrap: anywhere;

    h1 {
        font-size: 24px;
        margin-bottom: 20px;
        color: var(--md-sys-color-on-surface);
    }

    .mine-only-check {
        display: flex;
        align-items: center;
        font-size: 14px;
        color: var(--md-sys-color-on-surface-variant);
        cursor: pointer;
        user-select: none;

        input {
            cursor: pointer;
        }
    }

    .no-auth,
    .loading,
    .error,
    .empty {
        text-align: center;
        padding: 40px;
        color: var(--md-sys-color-on-surface-variant);
        font-size: 16px;
    }

    .error {
        color: var(--md-sys-color-error);
    }

    .warn-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .warn-item {
        min-width: 0;
        border: 1px solid var(--md-sys-color-outline-variant);
        border-radius: var(--md-sys-shape-corner-medium);
        padding: var(--md-sys-spacing-4);
        background: var(--md-sys-color-surface);
        box-shadow: var(--md-sys-elevation-level1);

        .warn-header {
            display: flex;
            flex-wrap: wrap;
            gap: var(--md-sys-spacing-2);
            justify-content: space-between;
            align-items: center;
            margin-bottom: var(--md-sys-spacing-3);
            padding-bottom: var(--md-sys-spacing-2);
            border-bottom: 1px solid var(--md-sys-color-outline-variant);

            .save-name {
                min-width: 0;
                font-size: 18px;
                font-weight: bold;
                color: var(--md-sys-color-primary);
                cursor: pointer;

                &:hover {
                    text-decoration: underline;
                }
            }

            .save-owner {
                font-size: 14px;
                color: var(--md-sys-color-on-surface-variant);
                cursor: pointer;

                &:hover {
                    color: var(--md-sys-color-primary);
                }
            }
        }

        .warn-body {
            margin-bottom: 12px;

            .warn-content {
                font-size: 16px;
                color: var(--md-sys-color-error);
                margin-bottom: 8px;
                word-break: break-word;
            }

            .warn-meta {
                display: flex;
                flex-wrap: wrap;
                gap: var(--md-sys-spacing-2) var(--md-sys-spacing-4);
                font-size: 13px;
                color: var(--md-sys-color-on-surface-variant);
            }
        }

        .warn-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 12px;
            color: var(--md-sys-color-on-surface-variant);

            .footer-left {
                display: flex;
                gap: 12px;
                align-items: center;
                flex-wrap: wrap;

                .time-diff {
                    color: var(--md-sys-color-warning);
                    font-weight: bold;
                }
            }

            .footer-right {
                display: flex;
                gap: 6px;
                align-items: center;
                button{
                    padding-left: 10px;
                    padding-right: 10px;
                }
            }

            @media (max-width: 520px) {
                flex-direction: column;
                align-items: stretch;
                gap: 8px;

                .footer-left {
                    align-self: flex-start;
                }

                .footer-right {
                    align-self: flex-end;
                }
            }
        }
    }
}
</style>
