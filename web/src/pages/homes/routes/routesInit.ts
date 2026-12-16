import { Router } from "vue-router";
import HomePage from "../HomePage.vue";
import HomePageOfficial from "../HomePageOfficial.vue";
import { addToRouter } from "@/app/router/addToRouter";
import { faq, homePageName } from "./routesNames";
import FAQ from "../FAQ.vue";
import Sudo from "../Sudo.vue";
import { getSiteConfig } from "@/app/siteConfig";

export function addHomesPages(r:Router){
    // 站点配置需在 addHomesPages 调用前加载完成（main.ts 启动时已注入）
    const homePage = getSiteConfig().isFork ? HomePage : HomePageOfficial
    addToRouter(r, [
        {
            path:"/",
            component:homePage,
            name:homePageName
        },
        {
            path:"/faq",
            component:FAQ,
            name:faq
        },
        {
            path:"/sudo",
            component:Sudo,
            name:'sudo'
        }
    ]);
}