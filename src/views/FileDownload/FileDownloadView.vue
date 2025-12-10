<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { decryptFile, calculateFileHash, verifyFileHash } from '@/utils/crypto';
import { 
  getFileList, 
  mockGetFileList, 
  downloadEncryptedFile, 
  mockDownloadEncryptedFile 
} from '@/api/download';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialProgress from '@/components/MaterialProgress.vue';
import MaterialBadge from '@/components/MaterialBadge.vue';

const router = useRouter();
const userStore = useUserStore();

// 文件列表状态
const fileList = ref([]);
const isLoadingFiles = ref(false);

// 下载状态
const downloadingFiles = ref({}); // { fileId: { progress, isDownloading, isDecrypting, error } }
const downloadResults = ref({}); // { fileId: { success, message, decryptedFile, hashVerified } }

// 私钥文件加载状态
const loadedPrivateKey = ref(''); // 加载的私钥
const loadedPrivateKeyName = ref(''); // 加载的私钥文件名
const privateKeyInput = ref(null); // 私钥文件输入元素
const isLoadingPrivateKey = ref(false);

// 消息提示
const alertMessage = ref('');
const alertType = ref('success');

// 是否使用模拟下载（用于测试）
// 设为 false 以使用真实服务器 API
const useMockDownload = ref(false);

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
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
};

/**
 * 格式化日期时间
 */
const formatDateTime = (dateString) => {
  if (!dateString) return '未知';
  const date = new Date(dateString);
  return date.toLocaleString('zh-CN');
};

/**
 * 检查是否已登录
 */
onMounted(() => {
  if (!userStore.isAuthenticated) {
    showAlert('请先登录后再下载文件', 'error');
    setTimeout(() => {
      router.push('/auth/signin-up');
    }, 2000);
  } else {
    loadFileList();
  }
});

/**
 * 加载文件列表
 */
const loadFileList = async () => {
  try {
    isLoadingFiles.value = true;
    clearAlert();

    let result;
    if (useMockDownload.value) {
      result = await mockGetFileList();
    } else {
      result = await getFileList();
    }

    if (result.success) {
      fileList.value = result.data || [];
      if (fileList.value.length === 0) {
        showAlert('暂无可用文件', 'info');
      }
    } else {
      showAlert(result.message || '加载文件列表失败', 'error');
    }
  } catch (error) {
    console.error('加载文件列表失败:', error);
    showAlert('加载文件列表失败，请重试', 'error');
  } finally {
    isLoadingFiles.value = false;
  }
};

/**
 * 触发选择私钥文件
 */
const triggerPrivateKeySelection = () => {
  if (privateKeyInput.value) {
    privateKeyInput.value.click();
  }
};

/**
 * 处理私钥文件选择
 */
const handlePrivateKeyFileSelected = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    isLoadingPrivateKey.value = true;
    clearAlert();

    // 读取文件内容
    const fileContent = await file.text();

    // 尝试解析为 JSON（如果是导出的密钥对文件）
    let privateKey = fileContent;
    try {
      const keyData = JSON.parse(fileContent);
      if (keyData.privateKey) {
        privateKey = keyData.privateKey;
      }
    } catch (e) {
      // 如果不是 JSON，直接使用文件内容
      privateKey = fileContent;
    }

    // 验证私钥格式（基本检查）
    if (!privateKey || privateKey.trim().length === 0) {
      throw new Error('私钥文件为空');
    }

    // 存储加载的私钥
    loadedPrivateKey.value = privateKey.trim();
    loadedPrivateKeyName.value = file.name;

    // 同时更新 userStore 的私钥（用于后续下载）
    // 需要更新 keyPair 对象中的 privateKey
    if (userStore.keyPair) {
      userStore.keyPair.privateKey = privateKey.trim();
    } else {
      // 如果还没有 keyPair，创建一个包含私钥的对象
      userStore.keyPair = {
        privateKey: privateKey.trim(),
        publicKey: userStore.publicKey, // 保留已有的公钥
        algorithm: userStore.algorithm || 'Kyber-768',
      };
    }

    showAlert(`私钥文件加载成功！文件名：${file.name}`, 'success');
  } catch (error) {
    console.error('加载私钥文件失败:', error);
    showAlert(error.message || '加载私钥文件失败', 'error');
    loadedPrivateKey.value = '';
    loadedPrivateKeyName.value = '';
  } finally {
    isLoadingPrivateKey.value = false;
    // 重置文件输入
    if (privateKeyInput.value) {
      privateKeyInput.value.value = '';
    }
  }
};

/**
 * 下载并解密文件
 */
const handleDownload = async (file) => {
  try {
    const fileId = file.fileId;
    
    // 检查用户是否有Kyber私钥（兼容多种存储位置）
    const privateKey = userStore.keyPair?.kem?.privateKey || userStore.privateKey;
    if (!privateKey) {
      showAlert('未找到Kyber私钥，无法解密文件。请先导入密钥或生成新密钥对。', 'error');
      console.error('🚨 私钥检查失败:', {
        'keyPair存在': !!userStore.keyPair,
        'keyPair.kem存在': !!userStore.keyPair?.kem,
        'keyPair.kem.privateKey存在': !!userStore.keyPair?.kem?.privateKey,
        'userStore.privateKey存在': !!userStore.privateKey,
      });
      return;
    }
    
    console.log('✅ 找到Kyber私钥,长度:', privateKey.length);

    // 初始化下载状态
    downloadingFiles.value[fileId] = {
      progress: 0,
      isDownloading: false,
      isDecrypting: false,
      error: null,
    };
    downloadResults.value[fileId] = null;

    clearAlert();

    // 1. 下载加密文件
    downloadingFiles.value[fileId].isDownloading = true;
    
    const downloadResult = useMockDownload.value
      ? await mockDownloadEncryptedFile(fileId, {
          onProgress: (loaded, total, progress) => {
            downloadingFiles.value[fileId].progress = progress;
          },
        })
      : await downloadEncryptedFile(fileId, {
          onProgress: (loaded, total, progress) => {
            downloadingFiles.value[fileId].progress = progress;
          },
        });

    if (!downloadResult.success) {
      throw new Error(downloadResult.message || '下载失败');
    }

    downloadingFiles.value[fileId].isDownloading = false;
    downloadingFiles.value[fileId].isDecrypting = true;
    downloadingFiles.value[fileId].progress = 100;

    // 2. 解密文件
    const { file: encryptedBlob, metadata } = downloadResult.data;
    
    if (!metadata.encryptedSessionKey || !metadata.iv) {
      throw new Error('文件元数据不完整，无法解密');
    }

    const decryptResult = await decryptFile(
      encryptedBlob,
      metadata.encryptedSessionKey,
      metadata.iv,
      privateKey,  // ← 使用检查后的privateKey变量
      metadata.fileName || file.fileName
    );

    downloadingFiles.value[fileId].isDecrypting = false;

    // 3. 验证文件哈希（如果服务器提供了哈希值）
    let hashVerified = null;
    if (metadata.fileHash) {
      const isValid = await verifyFileHash(decryptResult.decryptedFile, metadata.fileHash);
      hashVerified = isValid;
      if (!isValid) {
        showAlert(`文件下载完成，但哈希校验失败！文件可能已损坏。`, 'error');
      } else {
        showAlert(`文件下载并解密成功！哈希校验通过。`, 'success');
      }
    } else {
      showAlert(`文件下载并解密成功！`, 'success');
    }

    // 4. 保存解密后的文件
    const url = URL.createObjectURL(decryptResult.decryptedFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = decryptResult.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // 保存下载结果
    downloadResults.value[fileId] = {
      success: true,
      message: '文件下载并解密成功',
      decryptedFile: decryptResult.decryptedFile,
      hashVerified: hashVerified,
      fileName: decryptResult.fileName,
    };

    // 重置下载进度
    setTimeout(() => {
      downloadingFiles.value[fileId].progress = 0;
    }, 2000);
  } catch (error) {
    console.error('下载文件失败:', error);
    downloadingFiles.value[fileId].isDownloading = false;
    downloadingFiles.value[fileId].isDecrypting = false;
    downloadingFiles.value[fileId].error = error.message;
    downloadResults.value[fileId] = {
      success: false,
      message: error.message || '下载失败，请重试',
    };
    showAlert(error.message || '下载失败，请重试', 'error');
  }
};

/**
 * 取消下载（如果需要）
 */
const cancelDownload = (fileId) => {
  // 在实际实现中，这里应该中止 XMLHttpRequest
  if (downloadingFiles.value[fileId]) {
    downloadingFiles.value[fileId].isDownloading = false;
    downloadingFiles.value[fileId].isDecrypting = false;
    downloadingFiles.value[fileId].progress = 0;
  }
};

/**
 * 获取文件下载状态
 */
const getDownloadStatus = (fileId) => {
  return downloadingFiles.value[fileId] || {
    progress: 0,
    isDownloading: false,
    isDecrypting: false,
    error: null,
  };
};

/**
 * 获取文件下载结果
 */
const getDownloadResult = (fileId) => {
  return downloadResults.value[fileId] || null;
};
</script>

<template>
  <div class="container py-5">
    <div class="row justify-content-center">
      <div class="col-lg-10 col-md-12">
        <!-- 页面标题 -->
        <div class="text-center mb-5">
          <h2 class="mb-2">
            <i class="fas fa-download me-2 text-success"></i>
            文件下载
          </h2>
          <p class="lead text-muted">
            从服务器下载加密文件，使用私钥在本地解密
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

        <!-- 私钥文件加载卡片 -->
        <div class="card shadow border-0 mb-4">
          <div class="card-header bg-info text-white">
            <h6 class="mb-0">
              <i class="fas fa-key me-2"></i>
              加载私钥
            </h6>
          </div>
          <div class="card-body">
            <div class="row align-items-center">
              <div class="col-md-6">
                <p class="text-muted mb-3">
                  如果您之前导出过私钥文件（.json或.txt格式），可以在这里上传私钥文件来解密分享给您的文件。
                </p>
                <div class="d-flex gap-2">
                  <MaterialButton
                    variant="gradient"
                    color="info"
                    size="md"
                    :disabled="isLoadingPrivateKey"
                    @click="triggerPrivateKeySelection"
                  >
                    <i class="fas fa-upload me-2"></i>
                    {{ isLoadingPrivateKey ? '加载中...' : '选择私钥文件' }}
                  </MaterialButton>
                  <!-- 隐藏的文件输入框 -->
                  <input
                    ref="privateKeyInput"
                    type="file"
                    accept=".json,.txt,.pem"
                    style="display: none"
                    @change="handlePrivateKeyFileSelected"
                  />
                </div>
              </div>
              <div class="col-md-6">
                <div v-if="loadedPrivateKeyName" class="alert alert-success mb-0">
                  <i class="fas fa-check-circle me-2"></i>
                  <strong>已加载私钥：</strong>
                  {{ loadedPrivateKeyName }}
                </div>
                <div v-else class="alert alert-secondary mb-0">
                  <i class="fas fa-info-circle me-2"></i>
                  <strong>状态：</strong>
                  {{ userStore.privateKey ? '使用账户私钥' : '未加载私钥' }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 刷新按钮 -->
        <div class="text-end mb-4">
          <MaterialButton
            variant="outline"
            color="info"
            size="md"
            :disabled="isLoadingFiles"
            @click="loadFileList"
          >
            <i class="fas fa-sync-alt me-2" :class="{ 'fa-spin': isLoadingFiles }"></i>
            {{ isLoadingFiles ? '加载中...' : '刷新列表' }}
          </MaterialButton>
        </div>

        <!-- 文件列表卡片 -->
        <div class="card shadow-lg border-0 mb-4">
          <div class="card-header bg-gradient-success text-white">
            <h5 class="mb-0">
              <i class="fas fa-list me-2"></i>
              文件列表
            </h5>
          </div>
          <div class="card-body p-0">
            <!-- 加载状态 -->
            <div v-if="isLoadingFiles" class="text-center p-5">
              <div class="spinner-border text-success" role="status">
                <span class="visually-hidden">加载中...</span>
              </div>
              <p class="mt-3 text-muted">正在加载文件列表...</p>
            </div>

            <!-- 空列表 -->
            <div v-else-if="!hasFiles" class="text-center p-5">
              <i class="fas fa-inbox fa-3x text-muted mb-3"></i>
              <p class="text-muted">暂无可用文件</p>
              <MaterialButton
                variant="gradient"
                color="info"
                size="md"
                @click="loadFileList"
              >
                <i class="fas fa-sync-alt me-2"></i>
                刷新列表
              </MaterialButton>
            </div>

            <!-- 文件列表表格 -->
            <div v-else class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="bg-light">
                  <tr>
                    <th class="ps-4">文件名</th>
                    <th>大小</th>
                    <th>上传时间</th>
                    <th>状态</th>
                    <th class="text-end pe-4">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="file in fileList" :key="file.fileId">
                    <td class="ps-4">
                      <div class="d-flex align-items-center">
                        <i class="fas fa-file fa-2x text-success me-3"></i>
                        <div>
                          <h6 class="mb-0">{{ file.fileName }}</h6>
                          <small class="text-muted">ID: {{ file.fileId }}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="text-muted">{{ formatFileSize(file.fileSize) }}</span>
                    </td>
                    <td>
                      <span class="text-muted">{{ formatDateTime(file.uploadTime) }}</span>
                    </td>
                    <td>
                      <div v-if="getDownloadStatus(file.fileId).isDownloading || getDownloadStatus(file.fileId).isDecrypting">
                        <MaterialProgress 
                          :value="getDownloadStatus(file.fileId).progress" 
                          color="success" 
                          variant="contained"
                          class="mb-1"
                          style="width: 150px;"
                        />
                        <div class="small text-muted">
                          <i class="fas fa-spinner fa-spin me-1"></i>
                          {{ getDownloadStatus(file.fileId).isDownloading ? '下载中...' : '解密中...' }}
                        </div>
                      </div>
                      <div v-else-if="getDownloadResult(file.fileId)">
                        <MaterialBadge 
                          :color="getDownloadResult(file.fileId).success ? 'success' : 'danger'"
                          class="mb-1"
                        >
                          <i :class="getDownloadResult(file.fileId).success ? 'fas fa-check-circle' : 'fas fa-times-circle'"></i>
                          {{ getDownloadResult(file.fileId).success ? '已完成' : '失败' }}
                        </MaterialBadge>
                        <div v-if="getDownloadResult(file.fileId).hashVerified !== null" class="small text-muted">
                          <i :class="getDownloadResult(file.fileId).hashVerified ? 'fas fa-check text-success' : 'fas fa-times text-danger'"></i>
                          哈希{{ getDownloadResult(file.fileId).hashVerified ? '校验通过' : '校验失败' }}
                        </div>
                      </div>
                      <MaterialBadge v-else color="secondary">未下载</MaterialBadge>
                    </td>
                    <td class="text-end pe-4">
                      <MaterialButton
                        variant="gradient"
                        color="success"
                        size="sm"
                        :disabled="getDownloadStatus(file.fileId).isDownloading || getDownloadStatus(file.fileId).isDecrypting"
                        @click="handleDownload(file)"
                      >
                        <i class="fas fa-download me-1"></i>
                        下载并解密
                      </MaterialButton>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- 安全说明卡片 -->
        <div class="card shadow border-0">
          <div class="card-header bg-light">
            <h6 class="mb-0">
              <i class="fas fa-shield-alt me-2 text-success"></i>
              安全说明
            </h6>
          </div>
          <div class="card-body">
            <ul class="list-unstyled mb-0">
              <li class="mb-2">
                <i class="fas fa-lock me-2 text-success"></i>
                <strong>本地解密：</strong>
                <span class="text-muted">文件在本地使用您的私钥解密，服务器无法访问明文</span>
              </li>
              <li class="mb-2">
                <i class="fas fa-check-circle me-2 text-success"></i>
                <strong>哈希校验：</strong>
                <span class="text-muted">下载后自动验证文件完整性，确保文件未被篡改</span>
              </li>
              <li class="mb-2">
                <i class="fas fa-pause-circle me-2 text-success"></i>
                <strong>断点续传：</strong>
                <span class="text-muted">支持断点续传，下载中断后可继续下载</span>
              </li>
              <li class="mb-0">
                <i class="fas fa-key me-2 text-success"></i>
                <strong>密钥安全：</strong>
                <span class="text-muted">私钥仅存储在本地，不会上传到服务器</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.file-drop-zone {
  transition: all 0.3s ease;
}

.file-drop-zone:hover {
  background-color: rgba(0, 123, 255, 0.05);
}

.table th {
  border-top: none;
  font-weight: 600;
  font-size: 0.875rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.table td {
  vertical-align: middle;
}

.card {
  border-radius: 0.75rem;
}

.card-header {
  border-radius: 0.75rem 0.75rem 0 0 !important;
}
</style>







