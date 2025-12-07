<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useUserStore } from "@/stores/user";
import { getFileList, mockGetFileList, downloadEncryptedFile, deleteFile } from "@/api/download";
import { decryptFile } from "@/utils/crypto";
import MaterialButton from "@/components/MaterialButton.vue";
import MaterialAlert from "@/components/MaterialAlert.vue";
import MaterialBadge from "@/components/MaterialBadge.vue";

const router = useRouter();
const userStore = useUserStore();

// 文件列表状态
const fileList = ref([]);
const isLoadingFiles = ref(false);
const alertMessage = ref("");
const alertType = ref("success");
// 改为使用真实 API（不再使用 mock）
const useMockAPI = ref(false);
// 下载状态
const downloadingFileId = ref(null);
const decryptingFileId = ref(null);
// 删除状态
const deletingFileId = ref(null);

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
    // 传递当前用户的 ID 给 API（用于后端过滤）
    const result = await getFilesFunction(userStore.currentUser?.userId);

    if (result.success) {
      // 兼容后端 uploads.json 的字段（id, originalName, size, createdAt, encryptedSessionKey, iv）
      const raw = result.data || [];
      const mapped = (raw || []).map(item => {
        // 支持多种字段命名（mock vs 实际）
        return {
          fileId: item.fileId || item.id || item.fileId,
          fileName: item.fileName || item.originalName || item.fileName || item.originalName,
          fileSize: item.fileSize || item.size || item.fileSize || item.size,
          uploadTime: item.uploadTime || item.createdAt || item.uploadTime || item.createdAt,
          encryptedSessionKey: item.encryptedSessionKey || item.encryptedSessionKey || null,
          iv: item.iv || item.iv || null,
          fileHash: item.fileHash || item.fileHash || null,
        };
      });
      fileList.value = mapped;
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
 * 跳转到上传页面
 */
const goToUpload = () => {
  router.push('/app/upload');
};

/**
 * 删除文件
 */
const handleDeleteFile = async (file) => {
  if (!confirm(`确定要删除文件"${file.fileName}"吗？此操作不可恢复！`)) {
    return;
  }

  deletingFileId.value = file.fileId;
  try {
    showAlert(`正在删除文件: ${file.fileName}...`, "info");
    const result = await deleteFile(file.fileId);

    if (result.success) {
      showAlert(`文件"${file.fileName}"已删除`, "success");
      // 重新加载文件列表
      await loadFileList();
    } else {
      showAlert(`删除失败: ${result.message || "未知错误"}`, "error");
    }
  } catch (error) {
    console.error("删除文件失败:", error);
    showAlert(`删除失败: ${error.message || "网络错误"}`, "error");
  } finally {
    deletingFileId.value = null;
  }
};

/**
 * 跳转到下载页面
 */
const goToDownload = () => {
  router.push('/app/download');
};

/**
 * 下载原始加密文件
 */
const downloadEncrypted = async (file) => {
  if (!file || !file.fileId) {
    showAlert("文件ID缺失", "error");
    return;
  }

  downloadingFileId.value = file.fileId;
  try {
    showAlert(`正在下载加密文件: ${file.fileName}...`, "info");
    const result = await downloadEncryptedFile(file.fileId, {
      onProgress: (loaded, total, progress) => {
        // 可在此更新进度条（本例简化处理）
      },
    });

    if (result.success && result.data && result.data.file) {
      // 下载文件
      const blob = result.data.file;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `encrypted_${file.fileName}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showAlert(`已下载加密文件: ${file.fileName}`, "success");
    } else {
      showAlert(`下载失败: ${result.message || "未知错误"}`, "error");
    }
  } catch (error) {
    console.error("下载加密文件失败:", error);
    showAlert(`下载失败: ${error.message || "网络错误"}`, "error");
  } finally {
    downloadingFileId.value = null;
  }
};

/**
 * 下载并解密文件
 */
const downloadAndDecrypt = async (file) => {
  if (!file || !file.fileId) {
    showAlert("文件ID缺失", "error");
    return;
  }

  // 检查是否有加密信息
  if (!file.encryptedSessionKey || !file.iv) {
    showAlert("文件未加密或缺失加密信息", "info");
    // 直接下载原始文件
    return downloadEncrypted(file);
  }

  // 检查私钥
  if (!userStore.keyPair || !userStore.keyPair.kem || !userStore.keyPair.kem.privateKey) {
    showAlert("未找到私钥，请先在设置中导入或生成密钥对", "error");
    return;
  }

  decryptingFileId.value = file.fileId;
  try {
    showAlert(`正在下载并解密文件: ${file.fileName}...`, "info");
    const result = await downloadEncryptedFile(file.fileId);

    if (!result.success || !result.data || !result.data.file) {
      showAlert(`下载失败: ${result.message || "未知错误"}`, "error");
      return;
    }

    showAlert("文件已下载，正在解密...", "info");
    const encryptedBlob = result.data.file;
    
    // 解密文件
    const decrypted = await decryptFile(
      encryptedBlob,
      file.encryptedSessionKey,
      file.iv,
      userStore.keyPair.kem.privateKey,
      file.fileName
    );

    if (decrypted && decrypted.decryptedFile) {
      // 下载解密后的文件
      const url = URL.createObjectURL(decrypted.decryptedFile);
      const link = document.createElement("a");
      link.href = url;
      link.download = decrypted.fileName || file.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showAlert(`已下载解密文件: ${decrypted.fileName || file.fileName}`, "success");
    } else {
      showAlert("解密失败，请检查私钥是否正确", "error");
    }
  } catch (error) {
    console.error("下载或解密文件失败:", error);
    showAlert(`操作失败: ${error.message || "请稍后重试"}`, "error");
  } finally {
    decryptingFileId.value = null;
  }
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
                    <MaterialBadge :color="file.encryptedSessionKey ? 'warning' : 'success'" variant="gradient" size="sm">
                      {{ file.encryptedSessionKey ? '已加密' : '已上传' }}
                    </MaterialBadge>
                  </td>
                  <td>
                    <div class="d-flex gap-2">
                      <MaterialButton
                        variant="outline"
                        color="info"
                        size="sm"
                        :disabled="downloadingFileId === file.fileId"
                        @click="downloadEncrypted(file)"
                        title="下载原始加密文件"
                      >
                        <i class="fas fa-lock me-1"></i>
                        {{ downloadingFileId === file.fileId ? "下载中..." : "下载密文" }}
                      </MaterialButton>
                      <MaterialButton
                        v-if="file.encryptedSessionKey"
                        variant="outline"
                        color="success"
                        size="sm"
                        :disabled="decryptingFileId === file.fileId"
                        @click="downloadAndDecrypt(file)"
                        title="下载并用私钥解密"
                      >
                        <i class="fas fa-unlock me-1"></i>
                        {{ decryptingFileId === file.fileId ? "解密中..." : "下载解密" }}
                      </MaterialButton>
                      <MaterialButton
                        variant="outline"
                        color="danger"
                        size="sm"
                        :disabled="deletingFileId === file.fileId"
                        @click="handleDeleteFile(file)"
                        title="删除文件"
                      >
                        <i class="fas fa-trash me-1"></i>
                        {{ deletingFileId === file.fileId ? "删除中..." : "删除" }}
                      </MaterialButton>
                    </div>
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
