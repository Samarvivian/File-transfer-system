<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { getFileList, mockGetFileList } from '@/api/download';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialBadge from '@/components/MaterialBadge.vue';

const router = useRouter();
const userStore = useUserStore();

// 文件列表状态
const fileList = ref([]);
const isLoadingFiles = ref(false);
const alertMessage = ref('');
const alertType = ref('success');
const useMockAPI = ref(true);

// 计算属性
const hasFiles = computed(() => fileList.value.length > 0);

/**
 * 显示提示信息
 */
const showAlert = (message, type = 'success') => {
  alertMessage.value = message;
  alertType.value = type;
  setTimeout(() => {
    clearAlert();
  }, 5000);
};

/**
 * 清除提示信息
 */
const clearAlert = () => {
  alertMessage.value = '';
};

/**
 * 格式化文件大小
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
};

/**
 * 格式化日期
 */
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleString('zh-CN');
};

/**
 * 加载文件列表
 */
const loadFileList = async () => {
  if (!userStore.isAuthenticated) {
    showAlert('请先登录', 'error');
    router.push('/auth/signin-up');
    return;
  }

  isLoadingFiles.value = true;
  clearAlert();

  try {
    const getFilesFunction = useMockAPI.value ? mockGetFileList : getFileList;
    const result = await getFilesFunction();

    if (result.success) {
      fileList.value = result.data || [];
      if (fileList.value.length === 0) {
        showAlert('您还没有上传任何文件', 'info');
      }
    } else {
      showAlert(result.message || '加载文件列表失败', 'error');
      fileList.value = [];
    }
  } catch (error) {
    console.error('加载文件列表失败:', error);
    showAlert('加载文件列表失败，请重试', 'error');
    fileList.value = [];
  } finally {
    isLoadingFiles.value = false;
  }
};

/**
 * 跳转到下载页面
 */
const goToDownload = () => {
  router.push('/app/download');
};

/**
 * 跳转到上传页面
 */
const goToUpload = () => {
  router.push('/app/upload');
};

onMounted(() => {
  if (!userStore.isAuthenticated) {
    router.push('/auth/signin-up');
    return;
  }
  loadFileList();
});
</script>

<template>
  <div class="my-files-container">
    <!-- 页面标题 -->
    <div class="page-header mb-4">
      <h2 class="mb-2">
        <i class="fas fa-folder me-2 text-primary"></i>
        我的文件
      </h2>
      <p class="text-muted">
        查看您上传的所有文件
      </p>
    </div>

    <!-- 提示信息 -->
    <MaterialAlert
      v-if="alertMessage"
      :color="alertType === 'success' ? 'success' : alertType === 'error' ? 'danger' : 'info'"
      dismissible
      class="mb-4"
    >
      {{ alertMessage }}
    </MaterialAlert>

    <!-- 操作栏 -->
    <div class="action-bar mb-4">
      <MaterialButton
        variant="gradient"
        color="success"
        size="md"
        @click="goToUpload"
      >
        <i class="fas fa-plus me-2"></i>
        上传新文件
      </MaterialButton>
      <MaterialButton
        variant="outline"
        color="info"
        size="md"
        @click="loadFileList"
        :disabled="isLoadingFiles"
      >
        <i class="fas fa-sync-alt me-2" :class="{ 'fa-spin': isLoadingFiles }"></i>
        刷新列表
      </MaterialButton>
    </div>

    <!-- 文件列表 -->
    <div v-if="isLoadingFiles" class="text-center py-5">
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">加载中...</span>
      </div>
      <p class="mt-3 text-muted">正在加载文件列表...</p>
    </div>

    <div v-else-if="!hasFiles" class="empty-state text-center py-5">
      <i class="fas fa-folder-open fa-4x text-muted mb-3"></i>
      <h5 class="text-muted mb-2">暂无文件</h5>
      <p class="text-muted mb-4">您还没有上传任何文件，快去上传吧！</p>
      <MaterialButton
        variant="gradient"
        color="success"
        size="lg"
        @click="goToUpload"
      >
        <i class="fas fa-upload me-2"></i>
        上传文件
      </MaterialButton>
    </div>

    <div v-else class="file-list">
      <div class="card shadow border-0">
        <div class="card-header bg-gradient-primary text-white">
          <h5 class="mb-0">
            <i class="fas fa-list me-2"></i>
            文件列表 ({{ fileList.length }})
          </h5>
        </div>
        <div class="card-body p-0">
          <div class="table-responsive">
            <table class="table table-hover mb-0">
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>文件大小</th>
                  <th>上传时间</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="file in fileList" :key="file.fileId">
                  <td>
                    <div class="d-flex align-items-center">
                      <i class="fas fa-file me-2 text-info"></i>
                      <span>{{ file.fileName }}</span>
                    </div>
                  </td>
                  <td>{{ formatFileSize(file.fileSize) }}</td>
                  <td>{{ formatDate(file.uploadTime) }}</td>
                  <td>
                    <MaterialBadge color="success" variant="gradient" size="sm">
                      已上传
                    </MaterialBadge>
                  </td>
                  <td>
                    <MaterialButton
                      variant="outline"
                      color="info"
                      size="sm"
                      @click="goToDownload"
                    >
                      <i class="fas fa-download me-1"></i>
                      下载
                    </MaterialButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.my-files-container {
  max-width: 1200px;
  margin: 0 auto;
}

.page-header {
  text-align: center;
}

.action-bar {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.empty-state {
  padding: 4rem 2rem;
}

.file-list {
  margin-top: 2rem;
}

.table th {
  background-color: #f8f9fa;
  font-weight: 600;
  border-bottom: 2px solid #dee2e6;
}

.table td {
  vertical-align: middle;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
</style>
