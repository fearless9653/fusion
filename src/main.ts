import { createApp } from 'vue'
import App from '@/app/App.vue'
import { setupPlugins } from '@/app/plugins'
import { registerPwa } from '@/app/pwaUpdate'
import { logRepoInfo } from '@/app/repoInfo'
import '@/app/styles/main.css'

registerPwa()
logRepoInfo()

const app = createApp(App)
setupPlugins(app)
app.mount('#app')
