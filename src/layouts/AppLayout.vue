<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { getSharedFiles } from '@/api/share';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

// 整个界面背景图片
const backgroundImageInput = ref(null);
const backgroundImageUrl = ref('');

// 未读分享文件数量
const unreadSharesCount = ref(0);

// 加载未读分享数量
const loadUnreadSharesCount = async () => {
  if (!userStore.userId) return;
  
  try {
    const result = await getSharedFiles(userStore.userId);
    if (result.success) {
      unreadSharesCount.value = result.data.filter(file => !file.isRead).length;
    }
  } catch (error) {
    console.error('加载未读分享数量失败:', error);
  }
};

// 菜单项
const menuItems = [
  {
    name: '上传文件',
    icon: 'fa-upload',
    path: '/app/upload',
    routeName: 'file-upload',
  },
  {
    name: '下载文件',
    icon: 'fa-download',
    path: '/app/download',
    routeName: 'file-download',
  },
  {
    name: '我的文件',
    icon: 'fa-folder',
    path: '/app/my-files',
    routeName: 'my-files',
  },
  {
    name: '好友分享',
    icon: 'fa-share-alt',
    path: '/app/shared-files',
    routeName: 'shared-files',
    badge: computed(() => unreadSharesCount.value),
  },
  {
    name: '设置',
    icon: 'fa-cog',
    path: '/app/settings',
    routeName: 'settings',
  },
  {
    name: '我的朋友',
    icon: 'fa-user-friends',
    path: '/app/friends',
    routeName: 'friends',
  },
  {
    name: '常见问题',
    icon: 'fa-question-circle',
    path: '/app/faq',
    routeName: 'faq',
  },
];

// 当前激活的菜单项
const activeMenuItem = computed(() => {
  return menuItems.find(item => item.routeName === route.name) || menuItems[0];
});

// 导航到指定路由
const navigateTo = (item) => {
  router.push(item.path);
};

// 处理背景图片上传
const handleBackgroundUpload = (event) => {
  const file = event.target.files[0];
  if (file) {
    if (!file.type.startsWith('image/')) {
      alert('请上传图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      backgroundImageUrl.value = e.target.result;
      // 保存到本地存储
      localStorage.setItem('appBackgroundImage', e.target.result);
    };
    reader.readAsDataURL(file);
  }
};

// 移除背景图片
const removeBackground = () => {
  backgroundImageUrl.value = '';
  localStorage.removeItem('appBackgroundImage');
  if (backgroundImageInput.value) {
    backgroundImageInput.value.value = '';
  }
};

// 加载保存的背景图片
onMounted(() => {
  const savedBackground = localStorage.getItem('appBackgroundImage');
  if (savedBackground) {
    backgroundImageUrl.value = savedBackground;
  }
  
  // 检查是否已登录
  if (!userStore.isAuthenticated) {
    router.push('/auth/signin-up');
  }
  
  // 加载未读分享数量
  loadUnreadSharesCount();
  
  // 每30秒刷新一次未读数量
  setInterval(loadUnreadSharesCount, 30000);
});
</script>

<template>
  <div 
    class="app-layout"
    :style="{
      backgroundImage: backgroundImageUrl ? `url(${backgroundImageUrl})` : 'none',
    }"
  >
    <!-- 背景遮罩层（半透明） -->
    <div class="background-overlay"></div>
    
    <!-- 左侧功能区 -->
    <aside class="sidebar">
      <div class="sidebar-overlay"></div>
      <div class="sidebar-content">
        <!-- 用户信息 -->
        <div class="user-info mb-4">
          <div class="user-avatar">
            <img
              v-if="userStore.currentUser?.avatar"
              :src="userStore.currentUser.avatar"
              alt="用户头像"
              class="avatar-img"
            />
            <i v-else class="fas fa-user-circle"></i>
          </div>
          <div class="user-details">
            <h6 class="user-name mb-1">
              {{ userStore.currentUser?.username || '用户' }}
            </h6>
            <small class="user-email text-muted">
              {{ userStore.currentUser?.email || '' }}
            </small>
          </div>
        </div>

        <!-- 菜单项 -->
        <nav class="menu">
          <button
            v-for="item in menuItems"
            :key="item.routeName"
            class="menu-item"
            :class="{ active: activeMenuItem.routeName === item.routeName }"
            @click="navigateTo(item)"
          >
            <i class="fas" :class="item.icon"></i>
            <span>{{ item.name }}</span>
            <span
              v-if="item.badge && item.badge.value > 0"
              class="menu-badge"
            >
              {{ item.badge.value }}
            </span>
          </button>
        </nav>

        <!-- 背景设置 -->
        <div class="background-settings mt-auto">
          <label class="background-upload-label">
            <input
              ref="backgroundImageInput"
              type="file"
              accept="image/*"
              class="d-none"
              @change="handleBackgroundUpload"
            />
            <i class="fas fa-image me-2"></i>
            <span>上传背景</span>
          </label>
          <button
            v-if="backgroundImageUrl"
            class="remove-background-btn"
            @click="removeBackground"
            title="移除背景"
          >
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>
    </aside>

    <!-- 主内容区 -->
    <main class="main-content">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  min-height: 100vh;
  position: relative;
  background-color: #f5f5f5;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  background-attachment: fixed;
}

/* 背景遮罩层（半透明） */
.background-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(255, 255, 255, 0.7);
  z-index: 0;
  pointer-events: none;
}

/* 侧边栏样式 */
.sidebar {
  position: fixed;
  left: 0;
  top: 0;
  width: 280px;
  height: 100vh;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.9) 0%, rgba(118, 75, 162, 0.9) 100%);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  z-index: 1001;
  overflow-y: auto;
  overflow-x: hidden;
}

.sidebar-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(102, 126, 234, 0.85);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.sidebar-content {
  position: relative;
  z-index: 1;
  padding: 2rem 1.5rem;
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* 用户信息 */
.user-info {
  display: flex;
  align-items: center;
  padding: 1rem;
  background: rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.user-avatar {
  font-size: 3rem;
  color: rgba(255, 255, 255, 0.9);
  margin-right: 1rem;
  position: relative;
  width: 3rem;
  height: 3rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.user-avatar .avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid rgba(255, 255, 255, 0.3);
}

.user-details {
  flex: 1;
}

.user-name {
  color: #fff;
  font-weight: 600;
  font-size: 1rem;
  margin: 0;
}

.user-email {
  color: rgba(255, 255, 255, 0.8);
  font-size: 0.85rem;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 菜单项 */
.menu {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 1rem;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 1rem 1.25rem;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 10px;
  color: rgba(255, 255, 255, 0.9);
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  text-align: left;
  width: 100%;
}

.menu-item:hover {
  background: rgba(255, 255, 255, 0.2);
  transform: translateX(5px);
  color: #fff;
}

.menu-item.active {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.menu-item i {
  font-size: 1.2rem;
  margin-right: 1rem;
  width: 24px;
  text-align: center;
}

.menu-item span {
  flex: 1;
}

.menu-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  color: white;
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 10px;
  min-width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(245, 87, 108, 0.4);
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.1);
    opacity: 0.9;
  }
}

/* 背景设置 */
.background-settings {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  margin-top: auto;
}

.background-upload-label {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.75rem 1rem;
  background: rgba(255, 255, 255, 0.15);
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: all 0.3s ease;
  font-size: 0.9rem;
  font-weight: 500;
}

.background-upload-label:hover {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

.remove-background-btn {
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.15);
  border: none;
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.remove-background-btn:hover {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

/* 主内容区 */
.main-content {
  flex: 1;
  margin-left: 280px;
  min-height: 100vh;
  padding: 2rem;
  position: relative;
  z-index: 1;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .sidebar {
    width: 240px;
  }

  .main-content {
    margin-left: 240px;
    padding: 1rem;
  }
}

/* 滚动条样式 */
.sidebar::-webkit-scrollbar {
  width: 6px;
}

.sidebar::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.1);
}

.sidebar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.3);
  border-radius: 3px;
}

.sidebar::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.5);
}
</style>
