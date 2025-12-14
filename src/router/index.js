import { createRouter, createWebHistory } from 'vue-router';
import SignInUpView from '@/views/Auth/SignInUp.vue';
import FileUploadView from '@/views/FileUpload/FileUploadView.vue';
import FileDownloadView from '@/views/FileDownload/FileDownloadView.vue';
import SettingsView from '@/views/Settings/SettingsView.vue';
import FriendsView from '@/views/Friends/FriendsView.vue';
import MyFilesView from '@/views/MyFiles/MyFilesView.vue';
import SharedFilesView from '@/views/SharedFiles/SharedFilesView.vue';
import FAQView from '@/views/FAQ/FAQView.vue';
import SecurityDirectoryView from '@/views/SecurityDirectory/SecurityDirectoryView.vue';
import AppLayout from '@/layouts/AppLayout.vue';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/auth/signin-up' },
    { path: '/auth/signin-up', name: 'signin-up', component: SignInUpView },
    { path: '/auth', redirect: '/auth/signin-up' },
    {
      path: '/app',
      component: AppLayout,
      children: [
        { path: 'upload', name: 'file-upload', component: FileUploadView },
        { path: 'download', name: 'file-download', component: FileDownloadView },
        { path: 'settings', name: 'settings', component: SettingsView },
        { path: 'friends', name: 'friends', component: FriendsView },
        { path: 'my-files', name: 'my-files', component: MyFilesView },
        { path: 'shared-files', name: 'shared-files', component: SharedFilesView },
        { path: 'faq', name: 'faq', component: FAQView },
        { path: 'security-directory', name: 'security-directory', component: SecurityDirectoryView },
      ],
    },
    { path: '/upload', redirect: '/app/upload' },
    { path: '/download', redirect: '/app/download' },
    { path: '/settings', redirect: '/app/settings' },
  ],
});

export default router;
