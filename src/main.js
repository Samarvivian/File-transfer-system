import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router";

// Nucleo Icons
import "./assets/css/nucleo-icons.css";
import "./assets/css/nucleo-svg.css";

import materialKit from "./material-kit";
import { useUserStore } from "./stores/user";

const app = createApp(App);

const pinia = createPinia();
app.use(pinia);
app.use(router);
app.use(materialKit);

// 初始化用户状态（从本地存储恢复）
const userStore = useUserStore();
userStore.init();

app.mount("#app");
