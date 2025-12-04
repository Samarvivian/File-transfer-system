<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { encryptFile, encryptFileForFriends } from '@/utils/crypto';
import { uploadEncryptedFile, mockUploadEncryptedFile } from '@/api/upload';
import { getFriends } from '@/api/friends';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialProgress from '@/components/MaterialProgress.vue';

const router = useRouter();
const userStore = useUserStore();

// 文件选择状态
const selectedFile = ref(null);
const fileInput = ref(null);
const isDragOver = ref(false);

// 上传状态
const isUploading = ref(false);
const uploadProgress = ref(0);
const isEncrypting = ref(false);

// 消息提示
const alertMessage = ref('');
const alertType = ref('success'); // 'success' | 'error' | 'info'

// 上传结果
const uploadResult = ref(null);

// 是否使用模拟上传（用于测试）
// 设为 false 以使用真实服务器 API
const useMockUpload = ref(false);

// 好友分享功能
const friendsList = ref([]);
const selectedFriendsForSharing = ref([]);
const loadingFriends = ref(false);

// 计算属性
const canUpload = computed(() => {
  return selectedFile.value && userStore.isAuthenticated && !isUploading.value && !isEncrypting.value;
});

const fileSizeFormatted = computed(() => {
  if (!selectedFile.value) return '';
  const size = selectedFile.value.size;
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(2) + ' KB';
  if (size < 1024 * 1024 * 1024) return (size / (1024 * 1024)).toFixed(2) + ' MB';
  return (size / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
});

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
 * 检查是否已登录
 */
onMounted(() => {
  if (!userStore.isAuthenticated) {
    showAlert('请先登录后再上传文件', 'error');
    setTimeout(() => {
      router.push('/auth/signin-up');
    }, 2000);
  } else {
    loadFriendsList();
  }
});

/**
 * 加载好友列表（用于分享功能）
 */
const loadFriendsList = async () => {
  if (!userStore.currentUser?.userId) return;
  loadingFriends.value = true;
  try {
    const res = await getFriends(userStore.currentUser.userId);
    friendsList.value = res.results || res.data || [];
  } catch (err) {
    console.error('加载好友列表失败:', err);
  } finally {
    loadingFriends.value = false;
  }
};

/**
 * 处理文件选择
 */
const handleFileSelect = (event) => {
  const file = event.target.files[0];
  if (file) {
    selectedFile.value = file;
    uploadResult.value = null;
    clearAlert();
  }
};

/**
 * 处理拖拽进入
 */
const handleDragEnter = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = true;
};

/**
 * 处理拖拽离开
 */
const handleDragLeave = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;
};

/**
 * 处理拖拽悬停
 */
const handleDragOver = (event) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * 处理文件拖放
 */
const handleDrop = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;

  const files = event.dataTransfer.files;
  if (files.length > 0) {
    selectedFile.value = files[0];
    uploadResult.value = null;
    clearAlert();
  }
};

/**
 * 移除选择的文件
 */
const removeFile = () => {
  selectedFile.value = null;
  uploadResult.value = null;
  if (fileInput.value) {
    fileInput.value.value = '';
  }
  clearAlert();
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
 * 上传文件（完整流程）
 */
const handleUpload = async () => {
  if (!selectedFile.value) {
    showAlert('请先选择文件', 'error');
    return;
  }

  if (!userStore.isAuthenticated) {
    showAlert('请先登录', 'error');
    router.push('/auth/signin-up');
    return;
  }

  if (!userStore.publicKey) {
    showAlert('未找到公钥，请重新登录', 'error');
    return;
  }

  try {
    // 重置状态
    isEncrypting.value = true;
    isUploading.value = false;
    uploadProgress.value = 0;
    uploadResult.value = null;
    clearAlert();

    showAlert('正在加密文件...', 'info');

    // 1. 准备好友公钥列表
    let friendsForEncryption = [];
    if (selectedFriendsForSharing.value && selectedFriendsForSharing.value.length > 0) {
      friendsForEncryption = friendsList.value.filter(f => selectedFriendsForSharing.value.includes(f.userId));
    }

    // 2. 根据是否有好友选择，决定用哪个加密函数
    let encryptedData;
    if (friendsForEncryption.length > 0) {
      // 用好友公钥加密
      encryptedData = await encryptFileForFriends(
        selectedFile.value,
        userStore.publicKey,
        friendsForEncryption
      );
      showAlert(`文件加密完成，已分享给 ${friendsForEncryption.length} 个好友，正在上传...`, 'info');
    } else {
      // 仅用自己的公钥加密
      encryptedData = await encryptFile(selectedFile.value, userStore.publicKey);
      showAlert('文件加密完成，正在上传...', 'info');
    }

    isEncrypting.value = false;
    isUploading.value = true;

    // 3. 上传加密文件
    const uploadFunction = useMockUpload.value ? mockUploadEncryptedFile : uploadEncryptedFile;
    
    // 构建上传数据（根据是否有分享调整字段）
    const uploadData = {
      encryptedFile: encryptedData.encryptedFile,
      encryptedSessionKey: encryptedData.ownEncryptedSessionKey || encryptedData.encryptedSessionKey,
      iv: encryptedData.iv,
      fileName: encryptedData.fileName,
      fileSize: encryptedData.fileSize,
      uploaderId: userStore.currentUser?.userId || '',
      fileHash: encryptedData.fileHash || '',
    };

    // 如果有分享信息，添加到上传数据
    if (encryptedData.sharedWith && encryptedData.sharedWith.length > 0) {
      uploadData.sharedWith = encryptedData.sharedWith;
    }

    const result = await uploadFunction(
      uploadData,
      (progress) => {
        uploadProgress.value = progress;
      }
    );

    if (result.success) {
      uploadResult.value = result.data;
      showAlert(result.message, 'success');
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    console.error('上传失败:', error);
    showAlert(error.message || '上传失败，请重试', 'error');
  } finally {
    isUploading.value = false;
    isEncrypting.value = false;
    uploadProgress.value = 0;
  }
};

/**
 * 打开文件选择器
 */
const openFileSelector = () => {
  if (fileInput.value) {
    fileInput.value.click();
  }
};
</script>

<template>
  <div class="file-upload-container">
    <div class="container py-5">
      <div class="row justify-content-center">
        <div class="col-lg-8 col-md-10">
        <!-- 页面标题 -->
        <div class="text-center mb-5">
          <h2 class="mb-2">
            <i class="fas fa-lock me-2 text-info"></i>
            安全文件上传
          </h2>
          <p class="lead text-muted">
            使用后量子密码学（PQC）算法加密文件，确保传输安全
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

        <!-- 文件选择卡片 -->
        <div class="card shadow-lg border-0 mb-4">
          <div class="card-header bg-gradient-primary text-white">
            <h5 class="mb-0">
              <i class="fas fa-file-upload me-2"></i>
              选择文件
            </h5>
          </div>
          <div class="card-body p-4">
            <!-- 文件选择区域 -->
            <div
              class="file-drop-zone border-2 border-dashed rounded-3 p-5 text-center"
              :class="{
                'border-info': !isDragOver,
                'border-primary': isDragOver,
                'bg-light': isDragOver,
              }"
              @dragenter="handleDragEnter"
              @dragleave="handleDragLeave"
              @dragover="handleDragOver"
              @drop="handleDrop"
              @click="openFileSelector"
              style="cursor: pointer; transition: all 0.3s ease;"
            >
              <input
                ref="fileInput"
                type="file"
                class="d-none"
                @change="handleFileSelect"
              />

              <div v-if="!selectedFile">
                <i class="fas fa-cloud-upload-alt fa-3x text-muted mb-3"></i>
                <p class="mb-2">
                  <strong>点击或拖拽文件到此处</strong>
                </p>
                <p class="text-muted small mb-0">
                  支持所有文件类型，文件将在本地加密后上传
                </p>
              </div>

              <div v-else class="text-start">
                <div class="d-flex align-items-center justify-content-between">
                  <div class="d-flex align-items-center">
                    <i class="fas fa-file fa-2x text-info me-3"></i>
                    <div>
                      <h6 class="mb-1">{{ selectedFile.name }}</h6>
                      <small class="text-muted">{{ fileSizeFormatted }}</small>
                    </div>
                  </div>
                  <button
                    class="btn btn-sm btn-outline-danger"
                    @click.stop="removeFile"
                    type="button"
                  >
                    <i class="fas fa-times"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 加密信息卡片 -->
        <div v-if="selectedFile" class="card shadow border-0 mb-4">
          <div class="card-header bg-light">
            <h6 class="mb-0">
              <i class="fas fa-shield-alt me-2 text-info"></i>
              加密信息
            </h6>
          </div>
          <div class="card-body">
            <ul class="list-unstyled mb-0">
              <li class="mb-2">
                <i class="fas fa-key me-2 text-info"></i>
                <strong>加密算法：</strong>
                <span class="text-muted">Kyber-768 (密钥交换) + AES-256-GCM (文件加密)</span>
              </li>
              <li class="mb-2">
                <i class="fas fa-lock me-2 text-info"></i>
                <strong>会话密钥：</strong>
                <span class="text-muted">每次上传自动生成新的 AES-256 会话密钥</span>
              </li>
              <li class="mb-0">
                <i class="fas fa-user-shield me-2 text-info"></i>
                <strong>加密方式：</strong>
                <span class="text-muted">文件使用会话密钥加密，会话密钥使用您的公钥加密</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- 好友分享卡片 -->
        <div v-if="selectedFile" class="card shadow border-0 mb-4">
          <div class="card-header bg-light">
            <h6 class="mb-0">
              <i class="fas fa-share-alt me-2 text-info"></i>
              分享给好友（可选）
            </h6>
          </div>
          <div class="card-body">
            <p class="text-muted small mb-3">
              选择要分享此文件的好友。系统将使用他们的公钥加密会话密钥，只有他们才能解密文件。
            </p>
            <div v-if="loadingFriends" class="text-center">
              <div class="spinner-border spinner-border-sm text-info" role="status">
                <span class="visually-hidden">加载中...</span>
              </div>
            </div>
            <div v-else-if="friendsList.length === 0" class="text-muted small">
              暂无好友。请先添加好友。
            </div>
            <div v-else class="d-flex flex-wrap gap-2">
              <div v-for="friend in friendsList" :key="friend.userId" class="form-check">
                <input
                  :id="'friend-' + friend.userId"
                  type="checkbox"
                  class="form-check-input"
                  :value="friend.userId"
                  v-model="selectedFriendsForSharing"
                />
                <label :for="'friend-' + friend.userId" class="form-check-label">
                  {{ friend.username || friend.email }}
                </label>
              </div>
            </div>
            <div v-if="selectedFriendsForSharing.length > 0" class="mt-3 p-2 bg-light rounded">
              <small class="text-muted">
                已选择 {{ selectedFriendsForSharing.length }} 个好友
              </small>
            </div>
          </div>
        </div>

        <!-- 进度显示 -->
        <div v-if="isEncrypting || isUploading" class="card shadow border-0 mb-4">
          <div class="card-body">
            <div v-if="isEncrypting" class="mb-3">
              <div class="d-flex justify-content-between mb-2">
                <span class="text-muted">
                  <i class="fas fa-lock me-2"></i>
                  正在加密文件...
                </span>
              </div>
              <MaterialProgress :value="0" color="info" variant="contained" />
            </div>

            <div v-if="isUploading">
              <div class="d-flex justify-content-between mb-2">
                <span class="text-muted">
                  <i class="fas fa-cloud-upload-alt me-2"></i>
                  正在上传文件...
                </span>
                <span class="text-muted">{{ Math.round(uploadProgress) }}%</span>
              </div>
              <MaterialProgress :value="uploadProgress" color="success" variant="contained" />
            </div>
          </div>
        </div>

        <!-- 上传按钮 -->
        <div class="text-center mb-4">
          <MaterialButton
            variant="gradient"
            color="info"
            size="lg"
            :disabled="!canUpload"
            @click="handleUpload"
            class="me-2"
          >
            <i class="fas fa-upload me-2"></i>
            {{ isUploading ? '上传中...' : isEncrypting ? '加密中...' : '上传加密文件' }}
          </MaterialButton>

          <MaterialButton
            v-if="selectedFile"
            variant="outline"
            color="secondary"
            size="lg"
            :disabled="isUploading || isEncrypting"
            @click="removeFile"
          >
            <i class="fas fa-times me-2"></i>
            取消
          </MaterialButton>
        </div>

        <!-- 上传结果 -->
        <div v-if="uploadResult" class="card shadow border-0">
          <div class="card-header bg-success text-white">
            <h6 class="mb-0">
              <i class="fas fa-check-circle me-2"></i>
              上传成功
            </h6>
          </div>
          <div class="card-body">
            <ul class="list-unstyled mb-0">
              <li class="mb-2">
                <strong>文件 ID：</strong>
                <code>{{ uploadResult.id }}</code>
              </li>
              <li class="mb-2">
                <strong>文件名：</strong>
                {{ uploadResult.originalName }}
              </li>
              <li class="mb-2">
                <strong>文件大小：</strong>
                {{ formatFileSize(uploadResult.size) }}
              </li>
              <li class="mb-2">
                <strong>上传时间：</strong>
                {{ new Date(uploadResult.createdAt).toLocaleString() }}
              </li>
              <li v-if="uploadResult.sharedWith && uploadResult.sharedWith.length > 0" class="mb-0">
                <strong>已分享给：</strong>
                {{ uploadResult.sharedWith.length }} 个好友
              </li>
            </ul>
          </div>
        </div>

        <!-- 说明信息 -->
        <div class="card shadow-sm border-0 mt-4">
          <div class="card-body">
            <h6 class="mb-3">
              <i class="fas fa-info-circle me-2 text-info"></i>
              安全说明
            </h6>
            <ul class="list-unstyled mb-0 small text-muted">
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                文件在本地使用 AES-256-GCM 加密，服务器只接收密文
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                每次上传使用不同的会话密钥，确保安全性
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                会话密钥使用后量子密码学算法（Kyber）加密
              </li>
              <li class="mb-0">
                <i class="fas fa-check text-success me-2"></i>
                只有拥有对应私钥的用户才能解密文件
              </li>
            </ul>
          </div>
        </div>
      </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.file-drop-zone {
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.file-drop-zone:hover {
  background-color: rgba(0, 123, 255, 0.05);
}

.border-2 {
  border-width: 2px !important;
}

.border-dashed {
  border-style: dashed !important;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
</style>

