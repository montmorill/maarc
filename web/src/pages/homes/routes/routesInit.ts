import { Router } from "vue-router";
import HomePage from "../HomePage.vue";
import { addToRouter } from "@/app/router/addToRouter";
import { homePageName } from "./routesNames";
import Sudo from "../Sudo.vue";

export function addHomesPages(r:Router){
    addToRouter(r, [
        {
            path:"/",
            component:HomePage,
            name:homePageName
        },
        {
            path:"/sudo",
            component:Sudo,
            name:'sudo'
        }
    ]);
}
