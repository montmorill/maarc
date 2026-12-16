<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { guideInfo } from '@maarc/core/app/guideInfo';
import { useUserInfoStore } from '@/app/globalStores/userInfo';
import { useApiStore } from '@/app/com/apiStore';
import { useUniqueComponentsStore } from '@maarc/core/app/globalStores/uniqueComponents';
import { userTypeReadable, canRegister } from './models/utils';
import { RouterLink } from 'vue-router';
import { useIdentitiesRoutesJump } from './routes/routesJump';
import { loginExpireHrsDefault, useAuthLocalConfigStore } from '@/app/localConfig/authLocalConfig';
import { useBrowserInfoStore } from '@maarc/core/app/globalStores/browserInfo';
import { passwordResetName } from './routes/routesNames';
import M3Button from '@maarc/core/components/ui/M3Button.vue';
import M3Card from '@maarc/core/components/ui/M3Card.vue';
import M3TextField from '@maarc/core/components/ui/M3TextField.vue';
import M3Select from '@maarc/core/components/ui/M3Select.vue';
import M3Switch from '@maarc/core/components/ui/M3Switch.vue';

interface F3SsoAudienceIssuerOptions {
    id: string;
    displayName: string;
    origin: string;
    avatar: string;
    clientId: string;
}

interface F3SsoAudienceOptions {
    id: string;
    enabled: boolean;
    issuers: F3SsoAudienceIssuerOptions[];
}

const showAccountPasswordLogin = import.meta.env.VITE_ShowAccountPasswordLogin === 'true'
const enableSsoLogin = import.meta.env.VITE_EnableSsoLogin === 'true'
const apiUrlBase = import.meta.env.VITE_ApiUrlBase

const props = defineProps<{
    backAfterSuccess?:string
}>();
const router = useRouter()
const configStore = useAuthLocalConfigStore()
const { loginExpireHrs } = storeToRefs(configStore)
const { isIPhoneOrIPad } = useBrowserInfoStore()

const userName = ref<string>("")
const password = ref<string>("")
const setExpire = ref<boolean>(false);
const failedGuide = ref<string>();
const userInfoStore = useUserInfoStore()
const { userInfo } = storeToRefs(userInfoStore)
const api = useApiStore()
const { showPop } = useUniqueComponentsStore()
const { registerRoute } = useIdentitiesRoutesJump()

const showRegisterBtn = computed<boolean>(()=>
    canRegister(userInfo.value?.id, userInfo.value?.type))

const ssoConfig = ref<F3SsoAudienceOptions | undefined>()
const ssoLoading = ref<boolean>(false)

async function loadSsoConfig() {
    console.log({enableSsoLogin})
    ssoLoading.value = true
    try {
        const fetchUrl = `${apiUrlBase}/f3sso/aud/config`
        const res = await fetch(fetchUrl)
        if (!res.ok) return
        ssoConfig.value = await res.json() as F3SsoAudienceOptions
    } catch(e) {
        console.error(e)
        ssoConfig.value = undefined
    } finally {
        ssoLoading.value = false
    }
}

function ssoLogin(issuer: F3SsoAudienceIssuerOptions) {
    window.location.href = `${apiUrlBase}/f3sso/aud/auth?issuerId=${issuer.id}`
}

async function Login(){
    const loginResp = await api.auth.login(
        userName.value,
        password.value,
        Number(loginExpireHrs.value) || loginExpireHrsDefault
    )
    if (loginResp && loginResp.token) {
        showPop("登录成功", "success");
        api.setJwtToken(loginResp.token);
        userInfoStore.clearCache();
        await userInfoStore.getIdentityInfo(true);
        if (props.backAfterSuccess) {
            router.back()
        } else {
            router.push("/")
        }
    }else{
        const way = guideInfo.resetPassword || "请联系管理员重置"
        failedGuide.value = "如果忘记密码，" + way
    }
};
async function Logout() {
    api.clearJwtToken()
    userInfoStore.clearCache()
    showPop("已退出登录","success");
}

const expireOptions = [
    { label: '3小时', value: '3' },
    { label: '24小时', value: '24' },
    { label: '7天', value: '168' },
    { label: '30天', value: '720' },
    { label: '365天', value: '8760' },
]
const expireHrs = computed({
    get: () => String(loginExpireHrs.value),
    set: (value: string) => { loginExpireHrs.value = Number(value) },
})

const leftTimeDisplay = computed<string>(()=>{
    if(!userInfo){
        return '0小时';
    }
    const hours = userInfo.value.leftHours ?? 0;
    if(hours>72){
        return Math.round(hours/24)+'天';
    }
    return hours+'小时';
})

onMounted(async()=>{
    configStore.backCompat()
    await userInfoStore.getIdentityInfo(true);
    await loadSsoConfig();
})
</script>

<template>
<div class="loginPage">
    <h1>登录</h1>
    <M3Card variant="outlined" class="loginCard">
        <template v-if="showAccountPasswordLogin">
            <div class="formFields">
                <M3TextField v-model="userName" label="昵称" />
                <M3TextField v-model="password" label="密码" type="password" />
            </div>
            <div class="login">
                <M3Button v-if="showRegisterBtn" variant="outlined" @click="router.push(registerRoute())">
                    注册
                </M3Button>
                <M3Button @click="Login">登录</M3Button>
            </div>
            <div class="needExpire">
                <M3Switch v-model="setExpire" label="保持登录状态" />
                <M3Select v-if="setExpire" v-model="expireHrs" label="有效期" :options="expireOptions" />
            </div>
            <div v-show="setExpire" class="warnNote smallNote">仅在自己的设备上选择较长时间</div>
            <template v-if="failedGuide">
                <div class="guide">
                    <RouterLink :to="{name: passwordResetName}">如果忘记密码，点此重置</RouterLink>
                </div>
            </template>
            <div class="guide" v-else>
                <div><b>本应用对浏览器标准性非常敏感</b></div>
                <div>如果遇到异常现象，请先</div>
                <!-- 苹果设备的浏览器内核是系统的一部分，应该提示检查系统版本 -->
                <template v-if="isIPhoneOrIPad">
                    <div>在设置中确认设备<b>是否有苹果系统更新</b></div>
                    <div><b>如果苹果设备过旧，即使系统最新也可能出问题</b></div>
                </template>
                <template v-else>
                    <div>确认浏览器<b>是否“正规”</b></div>
                    <div>
                        <b>不要</b>使用“华为浏览器”、“夸克浏览器”、“百度App”等非正规浏览器（包括一切设备自带浏览器），
                        请确保使用 <b class="good">Edge、Chrome、Firefox、Safari</b> 这四个正规浏览器
                    </div>
                </template>
                <div>否则本程序可能无法正常工作</div>
                <div>如果使用正规浏览器后问题仍存在，请向管理员报告</div>
            </div>
        </template>
        <div v-if="enableSsoLogin" class="ssoLogin">
            <div v-if="ssoLoading">正在加载 SSO 登录选项…</div>
            <div v-else-if="ssoConfig?.enabled && ssoConfig.issuers.length > 0">
                <div v-for="issuer in ssoConfig.issuers" :key="issuer.id" class="ssoIssuer">
                    <M3Button variant="tonal" @click="ssoLogin(issuer)">
                        使用 {{ issuer.displayName }} 账号登录
                    </M3Button>
                </div>
            </div>
        </div>
    </M3Card>
    <div class="loginInfo" v-if="userInfo">
        <div>
            当前登录：[{{ userTypeReadable(userInfo.type??0) }}]{{ userInfo.name }}<br/>
            登录有效期：{{ leftTimeDisplay }}
        </div>
        <M3Button variant="outlined" size="sm" @click="Logout">退出登录</M3Button>
    </div>
</div>
</template>


