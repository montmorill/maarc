import { Router } from "vue-router";
import { addToRouter } from "@/app/router/addToRouter";
import { forkMaarcName, clientDownloadName } from "./routesNames";
import ForkMaarc from "../ForkMaarc.vue";
import ClientDownload from "../ClientDownload.vue";

export function addEtcPages(r: Router) {
    addToRouter(r, routes);
}

const routes = [
    {
        path: "/fork-maarc",
        component: ForkMaarc,
        name: forkMaarcName
    },
    {
        path: "/client-download",
        component: ClientDownload,
        name: clientDownloadName
    }
]
